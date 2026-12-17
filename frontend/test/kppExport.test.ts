import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { buildExportModel } from "../src/exportFormats/shared/exportModel";
import { buildKppFiles } from "../src/exportFormats/kpp/writer";
import { fortranReal } from "../src/exportFormats/kpp/fortran";
import { KppVariant } from "../src/exportFormats/kpp/variants";
import { KPP_REACTION_TYPES } from "../src/exportFormats/kpp/rates";
import { wrfChem } from "../src/exportFormats/kpp";
import { buildExportFamily, withJpl19Reaction } from "./fixtures/exportFixture";
import { Family } from "../src/types/chemistryModels";

const build = (variant: KppVariant, edit?: (family: Family) => Family) => {
  const { family } = buildExportFamily();
  const edited = edit ? edit(family) : family;
  return buildKppFiles(
    buildExportModel(edited.mechanisms[0], edited),
    variant,
    "chapman",
  );
};

/** Gives the line of the .eqn file of a reaction. */
const eqnLine = (files: Record<string, string>, name: string) =>
  files["chapman.eqn"].split("\n").find((l) => l.includes(`:${name}}`))!;

describe("fortranReal", () => {
  it("writes real literals of kind dp", () => {
    expect(fortranReal(300)).toBe("300.0_dp");
    expect(fortranReal(-1500)).toBe("-1500.0_dp");
    expect(fortranReal(0.6)).toBe("0.6_dp");
    expect(fortranReal(3e-12)).toBe("3e-12_dp");
  });
});

describe("buildKppFiles", () => {
  it("writes the .def, .spc, .eqn and .rpt files", () => {
    expect(Object.keys(build("kpp").files)).toEqual([
      "chapman.def",
      "chapman.spc",
      "chapman.eqn",
      "chapman.rpt",
    ]);
    expect(Object.keys(build("wrf").files)).toContain("chapman.hnr");
  });

  it("writes the variable and fixed species", () => {
    const spc = build("kpp").files["chapman.spc"];
    expect(spc).toContain("#DEFVAR\n O3 = IGNORE ;");
    expect(spc).toContain(" CO = IGNORE ;");
    expect(spc).toContain("#DEFFIX\n M = IGNORE ; {air density}");
    // A fixed species is not a variable species.
    expect(spc.split("#DEFFIX")[0]).not.toContain(" O2 =");
  });

  it("writes the rate of each reaction in molecule units", () => {
    const { files } = build("kpp");
    expect(eqnLine(files, "NO_O3")).toMatch(
      /NO \+ O3 = NO2 \+ O2\s+: 3e-12_dp \* EXP\(-1500\.0_dp \/ TEMP\) ;$/,
    );
    expect(eqnLine(files, "O_O2_M")).toMatch(
      /O \+ O2 \+ M = O3 \+ M\s+: 6e-34_dp \* \(TEMP \/ 300\.0_dp\)\*\*\(-2\.4_dp\) ;$/,
    );
    expect(eqnLine(files, "jo3_a")).toMatch(
      /O3 \+ hv = O1D \+ O2\s+: j\(Pj_o31d\) ;$/,
    );
    expect(eqnLine(files, "usr_CO_OH")).toMatch(
      /CO = 0\.5 CO2\s+: usr_CO_OH\( temp, c_m \) ;$/,
    );
  });

  it("uses MUSICA_TROE in plain KPP and JPL_TROE in WRF-Chem", () => {
    const kpp = build("kpp").files;
    expect(eqnLine(kpp, "NO_O_M")).toContain(
      "MUSICA_TROE(9.1e-32_dp, -1.5_dp, 0.0_dp, 3e-11_dp, 0.0_dp, 0.0_dp, 0.6_dp, 1.0_dp, TEMP, C_M)",
    );
    expect(kpp["chapman.def"]).toContain(
      "! The Troe rate of MUSICA, for the Troe reactions that JPL_TROE cannot express.\nREAL(kind=dp) FUNCTION MUSICA_TROE",
    );
    const wrf = build("wrf").files;
    expect(eqnLine(wrf, "NO_O_M")).toContain(
      "JPL_TROE(9.1e-32_dp, 1.5_dp, 3e-11_dp, 0.0_dp, 0.6_dp, TEMP, C_M)",
    );
    expect(wrf["chapman.def"]).not.toContain("FUNCTION MUSICA_TROE");
  });

  it("writes a JPL-19 chemical activation rate with its Fortran function", () => {
    const { files, problems } = build("kpp", withJpl19Reaction);
    expect(eqnLine(files, "CO_O_jpl19")).toContain(
      "MUSICA_TERNARY_JPL19(6.9e-33_dp, -2.1_dp, 0.0_dp, 298.0_dp, 1.1e-12_dp, 1.3_dp, 0.0_dp, 298.0_dp, 1.85e-13_dp, 0.0_dp, -65.0_dp, 298.0_dp, 0.6_dp, 1.0_dp, TEMP, C_M)",
    );
    expect(files["chapman.def"]).toContain(
      "MUSICA_TERNARY_JPL19 = kf + kint * (1._dp - kf / kinf)",
    );
    expect(problems.map((p) => p.message).join(" ")).not.toContain("JPL19");
  });

  it("leaves out a reaction that KPP cannot express and reports it", () => {
    const { files, problems } = build("kpp");
    expect(files["chapman.eqn"]).toContain(
      "// Left out: KPP has no rate for a surface reaction.\n// {6:N2O5_aer} NO2 = 2 NO",
    );
    expect(problems).toEqual([
      expect.objectContaining({
        severity: "error",
        item: "N2O5_aer: NO2 -> 2 NO",
        message: "KPP has no rate for a surface reaction.",
      }),
    ]);
    expect(files["chapman.rpt"]).toContain(
      " N2O5_aer: NO2 -> 2 NO: KPP has no rate for a surface reaction.",
    );
    expect(files["chapman.rpt"]).toContain(
      "Species that appear only as products\n O1D\n CO2",
    );
  });

  it("adds the Fortran function of each custom rate to the .def file", () => {
    for (const variant of ["kpp", "wrf", "boxmox"] as const) {
      expect(build(variant).files["chapman.def"]).toContain(
        "REAL(KIND=dp) FUNCTION usr_CO_OH( temp, c_m )",
      );
    }
  });

  it("writes the .def file of each variant", () => {
    const kpp = build("kpp").files["chapman.def"];
    expect(kpp).toMatch(/^#include atoms\n#include chapman\.spc/);
    expect(kpp).toContain("#INTEGRATOR rosenbrock");
    expect(kpp).toContain("  C_M = C(ind_M)");

    const wrf = build("wrf").files["chapman.def"];
    expect(wrf).toMatch(/^#include atoms_red\n/);
    expect(wrf).toContain("FUNCTION JPL_TROE");
    expect(wrf).toContain("FUNCTION vbs_yield");
    expect(wrf.trim()).toMatch(/#ENDINLINE$/);

    const boxmox = build("boxmox").files["chapman.def"];
    expect(boxmox).toContain("#include ../boxmox/wrapper");
    expect(boxmox).toContain("c_m = C(ind_M)");
  });

  it("uses the same .spc and .eqn files for WRF-Chem and BOXMOX", () => {
    const wrf = build("wrf").files;
    const boxmox = build("boxmox").files;
    expect(boxmox["chapman.spc"]).toBe(wrf["chapman.spc"]);
    expect(boxmox["chapman.eqn"]).toBe(wrf["chapman.eqn"]);
  });

  it("needs a WRF-Chem photolysis rate in WRF-Chem but not in plain KPP", () => {
    const noPhotoRate = (family: Family) => ({
      ...family,
      reactions: family.reactions.map((r) =>
        r.type === "PHOTOLYSIS" ? { ...r, otherProperties: {} } : r,
      ),
    });
    const wrf = build("wrf", noPhotoRate);
    expect(wrf.problems.map((p) => p.message)).toContain(
      "The reaction has no WRF-Chem photolysis rate (wrf_chem.photo_rate).",
    );
    const kpp = build("kpp", noPhotoRate);
    expect(eqnLine(kpp.files, "jo3_a")).toContain(": j(Pj_jo3_a) ;");
    expect(kpp.files["chapman.def"]).toContain(
      "INTEGER, PARAMETER :: Pj_jo3_a = 1",
    );
  });

  it("uses only the WRF-Chem coefficient with the WRF-Chem photolysis rate", () => {
    // The scaling factor goes with the MUSICA rate. The coefficient goes with
    // the WRF-Chem rate.
    const scaledPhotolysis = (family: Family) => ({
      ...family,
      reactions: family.reactions.map((r) =>
        r.type === "PHOTOLYSIS"
          ? {
              ...r,
              attributes: {
                ...r.attributes,
                scalingFactor: { name: "Scaling Factor", value: 0.1 },
              },
              otherProperties: {
                ...r.otherProperties,
                wrf_chem: { photo_rate: "no2", photo_rate_coefficient: 0.2 },
              },
            }
          : r,
      ),
    });
    expect(eqnLine(build("wrf", scaledPhotolysis).files, "jo3_a")).toContain(
      ": 0.2_dp * j(Pj_no2) ;",
    );
  });

  it("treats the old No WRF Rate name as a missing WRF-Chem rate", () => {
    const noWrfRate = (family: Family) => ({
      ...family,
      reactions: family.reactions.map((r) =>
        r.type === "PHOTOLYSIS"
          ? {
              ...r,
              otherProperties: {
                ...r.otherProperties,
                wrf_chem: { photo_rate: "No WRF Rate" },
              },
            }
          : r,
      ),
    });
    const wrf = build("wrf", noWrfRate);
    expect(wrf.files["chapman.eqn"]).not.toContain("No WRF Rate");
    expect(wrf.problems.map((p) => p.message)).toContain(
      "The reaction has no WRF-Chem photolysis rate (wrf_chem.photo_rate).",
    );
    expect(eqnLine(build("kpp", noWrfRate).files, "jo3_a")).toContain(
      ": j(Pj_jo3_a) ;",
    );
  });

  it("writes the molecular weight in g mol-1 in the .hnr file", () => {
    const withHenry = (family: Family) => ({
      ...family,
      species: family.species.map((s) =>
        s.name === "O3"
          ? {
              ...s,
              molecularWeight: 0.0479982,
              otherProperties: {
                ...s.otherProperties,
                henrys_law: { type: 1, kh_298: "1.03E-02", dh_r: "2830" },
              },
            }
          : s,
      ),
    });
    expect(build("wrf", withHenry).files["chapman.hnr"]).toContain(
      "O3,1,47.9982,1.03E-02,2830,",
    );
  });

  it("adds the WRF-Chem species diagnostics as products", () => {
    const withDiagnostic = (family: Family) => ({
      ...family,
      mechanisms: family.mechanisms.map((m) => ({
        ...m,
        otherProperties: {
          ...m.otherProperties,
          wrf_chem: {
            species_diagnostics: [
              {
                name: "NO_O3_DIAG",
                first: { species: "O3" },
                second: { species: "NO" },
              },
            ],
          },
        },
      })),
    });
    const { files } = build("wrf", withDiagnostic);
    expect(eqnLine(files, "NO_O3")).toContain(
      "NO + O3 = NO_O3_DIAG + NO2 + O2",
    );
    expect(files["chapman.spc"]).toContain(" NO_O3_DIAG = IGNORE ;");
  });

  it("counts a reactant with coefficient 2 as a pair for a diagnostic", () => {
    // The old Chemistry Cafe wrote RO2 + RO2 diagnostics for CH3O2 + CH3O2.
    const withSelfReaction = (family: Family) => {
      const o3 = family.species.find((s) => s.name === "O3")!;
      return {
        ...family,
        reactions: family.reactions.map((r) =>
          r.name === "NO_O3"
            ? { ...r, reactants: [{ speciesId: o3.id, coefficient: 2 }] }
            : r,
        ),
        mechanisms: family.mechanisms.map((m) => ({
          ...m,
          otherProperties: {
            ...m.otherProperties,
            wrf_chem: {
              species_diagnostics: [
                {
                  name: "O3_O3_DIAG",
                  first: { species: "O3" },
                  second: { species: "O3" },
                },
              ],
            },
          },
        })),
      };
    };
    expect(eqnLine(build("wrf", withSelfReaction).files, "NO_O3")).toContain(
      "2 O3 = O3_O3_DIAG + NO2 + O2",
    );
  });

  it("refuses a species name that KPP cannot read", () => {
    const { problems, files } = build("kpp", (family) => ({
      ...family,
      species: family.species.map((s) =>
        s.name === "CO" ? { ...s, name: "CO-2" } : s,
      ),
    }));
    expect(problems.map((p) => p.item)).toContain("CO-2");
    expect(files["chapman.spc"]).not.toContain("CO-2");
    expect(files["chapman.eqn"]).toContain(
      '// Left out: The species name "CO-2" is not valid in KPP.',
    );
  });

  it("refuses the E parameter of an Arrhenius reaction", () => {
    const { problems } = build("kpp", (family) => ({
      ...family,
      reactions: family.reactions.map((r) =>
        r.name === "NO_O3"
          ? { ...r, attributes: { ...r.attributes, E: { value: 1 } } }
          : r,
      ),
    }));
    expect(problems.map((p) => p.message)).toContain(
      "KPP has no pressure in its rates, so it cannot express the E parameter.",
    );
  });
});

describe("KPP formats", () => {
  it("put the files in a .zip file", async () => {
    const { family, mechanism } = buildExportFamily();
    const blob = await wrfChem.write({ mechanism, family }, "x");
    const zip = await JSZip.loadAsync(blob);
    expect(Object.keys(zip.files).sort()).toEqual([
      "x.def",
      "x.eqn",
      "x.hnr",
      "x.rpt",
      "x.spc",
    ]);
  });
});

describe("KPP_REACTION_TYPES", () => {
  it("lists the reaction types that KPP writes without a custom rate", () => {
    expect([...KPP_REACTION_TYPES].sort()).toEqual([
      "ARRHENIUS",
      "PHOTOLYSIS",
      "TAYLOR_SERIES",
      "TERNARY_CHEMICAL_ACTIVATION",
      "TERNARY_CHEMICAL_ACTIVATION_JPL19",
      "TROE",
      "TUNNELING",
    ]);
  });
});

describe("check", () => {
  it("gives the problems of the writer", () => {
    const { family, mechanism } = buildExportFamily();
    const items = (problems: { item: string; message: string }[]) =>
      problems.map((p) => `${p.item}: ${p.message}`);
    expect(items(wrfChem.check!({ mechanism, family }))).toEqual(
      items(build("wrf").problems),
    );
  });
});
