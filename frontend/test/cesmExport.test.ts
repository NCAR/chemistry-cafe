import { describe, expect, it } from "vitest";
import { buildExportModel } from "../src/exportFormats/shared/exportModel";
import { buildCesmFiles } from "../src/exportFormats/cesm/writer";
import { buildExportFamily } from "./fixtures/exportFixture";
import { Family } from "../src/types/chemistryModels";

const build = (edit?: (family: Family) => Family) => {
  const { family } = buildExportFamily();
  const edited = edit ? edit(family) : family;
  return buildCesmFiles(
    buildExportModel(edited.mechanisms[0], edited),
    "chapman",
  );
};

/** Gives the lines of a section of the .in file, without the blank lines. */
const section = (files: Record<string, string>, name: string) => {
  const text = files["chapman.in"];
  const start = text.indexOf(`      ${name}\n`);
  const end = text.indexOf(`      End ${name}`, start);
  return text
    .slice(start + name.length + 7, end)
    .split("\n")
    .filter((l) => l.trim());
};

/** Gives the line of the .in file of a reaction. */
const line = (files: Record<string, string>, label: string) =>
  files["chapman.in"].split("\n").find((l) => l.startsWith(`[${label}`))!;

/** Edits the cam_chem properties of the mechanism. */
const withMechanism =
  (camChem: Record<string, unknown>) =>
  (family: Family): Family => ({
    ...family,
    mechanisms: family.mechanisms.map((m) => ({
      ...m,
      otherProperties: { ...m.otherProperties, cam_chem: camChem },
    })),
  });

describe("buildCesmFiles", () => {
  it("writes the .in, .species and .rpt files", () => {
    expect(Object.keys(build().files)).toEqual([
      "chapman.in",
      "chapman.species",
      "chapman.rpt",
    ]);
  });

  it("writes the rate of each reaction type in molecule units", () => {
    const { files } = build();
    expect(line(files, "NO_O3")).toMatch(
      /NO \+ O3 {2}-> NO2 \+ O2 +; 3e-12, -1500 $/,
    );
    // CAM gives k0 (300/T)^n, so n is -k0_B. The equation names M.
    expect(line(files, "NO_O_M")).toMatch(
      /NO \+ O \+ M {2}-> NO2 \+ M +; 9\.1e-32, 1\.5, 3e-11, 0, 0\.6 $/,
    );
    // CAM computes a user rate in its own code, so it has no numbers.
    expect(line(files, "usr_CO_OH")).toMatch(/CO {2}-> 0\.5\*CO2 $/);
    expect(line(files, "jo3_a")).toMatch(/^\[jo3_a\] +O3 \+ hv -> O1D \+ O2 $/);
  });

  it("leaves out a reaction that CESM cannot express and reports it", () => {
    const { files, problems } = build();
    expect(problems.map((p) => [p.item.split(":")[0], p.message])).toEqual([
      [
        "O_O2_M",
        "CESM has no (T/D)^B term in its Arrhenius rate, so it cannot express B.",
      ],
      ["N2O5_aer", "CESM has no rate of the SURFACE type."],
    ]);
    expect(files["chapman.in"]).toContain(
      "* [O_O2_M,cph=101.39] O + O2 + M -> O3 + M",
    );
    expect(files["chapman.rpt"]).toContain("error: N2O5_aer");
  });

  it("writes the species sections from the cam_chem properties", () => {
    const { files } = build(
      withMechanism({
        fixed: ["N2"],
        not_transported: ["O"],
        external_forcing: [
          { species: "NO", forcing: "Code" },
          { species: "NO2", forcing: "File" },
        ],
      }),
    );
    expect(section(files, "Solution")).toEqual([
      " CO,",
      " NO -> NO,",
      " NO2 -> NO2,",
      " O2 -> O2,",
      " O3 -> O3,",
      " O -> O,",
      " H2O",
    ]);
    expect(section(files, "Fixed")).toEqual([" M, N2"]);
    expect(section(files, "Not-Transported")).toEqual([" O"]);
    expect(section(files, "Explicit")).toEqual([" CO"]);
    expect(section(files, "Implicit")).toEqual([" O3", " H2O"]);
    expect(section(files, "Ext Forcing")).toEqual([" NO2 <- dataset ", " NO "]);
  });

  it("adds the species of the externals of the mechanism", () => {
    const { files } = build((family) => {
      const withExternal = withMechanism({ externals: ["soa"] })(family);
      return {
        ...withExternal,
        species: [
          ...withExternal.species,
          {
            ...withExternal.species[0],
            id: "species-soag" as Family["id"],
            name: "SOAG",
            description: "SOA gas",
            otherProperties: {
              formula: "C",
              cam_chem: { externals: ["soa"], solve: "implicit" },
            },
          },
        ],
      };
    });
    expect(section(files, "Solution")).toContain(" SOAG -> C,");
    expect(files["chapman.species"]).toContain("SOAG;C;SOA gas;;implicit;N;N");
  });

  it("adds the reaction diagnostics that the mechanism lists", () => {
    const { files } = build((family) => ({
      ...withMechanism({ rdiags: [{ name: "NDEP", formula: "N" }] })(family),
      reactions: family.reactions.map((r) =>
        r.name === "NO_O3"
          ? {
              ...r,
              otherProperties: {
                cam_chem: { rdiags: [{ name: "NDEP", coefficient: 1 }] },
              },
            }
          : r,
      ),
    }));
    expect(line(files, "NO_O3")).toContain("-> NO2 + O2 + 1*NDEP ");
    expect(section(files, "Solution")).toContain(" NDEP -> N,");
    expect(section(files, "Explicit")).toContain(" NDEP");
  });

  it("lists a reaction diagnostic that the mechanism does not list, but not as a product", () => {
    const { files } = build((family) => ({
      ...family,
      reactions: family.reactions.map((r) =>
        r.name === "NO_O3"
          ? {
              ...r,
              otherProperties: {
                cam_chem: {
                  rdiags: [{ name: "NDEP", coefficient: 1, formula: "N" }],
                },
              },
            }
          : r,
      ),
    }));
    expect(line(files, "NO_O3")).not.toContain("NDEP");
    expect(section(files, "Solution")).toContain(" NDEP -> N,");
    expect(section(files, "Explicit")).toContain(" NDEP");
    expect(files["chapman.species"]).toContain(
      "NDEP;N;Diagnostic;None;Explicit;N;N",
    );
  });

  it("writes the species diagnostics and their namelist", () => {
    const { files } = build((family) => {
      const o3 = family.species.find((s) => s.name === "O3")!;
      return {
        ...withMechanism({
          species_diagnostics: [
            {
              name: "O3_O3",
              first: { species: "O3" },
              second: { species: "O3" },
            },
          ],
        })(family),
        reactions: family.reactions.map((r) =>
          r.name === "NO_O3"
            ? { ...r, reactants: [{ speciesId: o3.id, coefficient: 2 }] }
            : r,
        ),
      };
    });
    // CAM has no coefficients on the reactants.
    expect(line(files, "NO_O3")).toMatch(/O3 \+ O3 {2}-> O3_O3 \+ NO2 \+ O2 /);
    expect(section(files, "Solution")).toContain(" O3_O3,");
    expect(files["chapman.atm_in"]).toBe(" ' O3_O3 = NO_O3 '\n");
  });
});
