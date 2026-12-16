import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  parseReactionCsv,
  reactionsToCsvRows,
} from "../src/helpers/reactionCsv";
import { defaultRateUnitsByType } from "../src/helpers/rateUnits";
import { AVOGADRO_CONSTANT } from "../src/helpers/constants";
import { Family, Reaction } from "../src/types/chemistryModels";

const NO = "00000000-0000-0000-0000-000000000001" as UUID;
const O3 = "00000000-0000-0000-0000-000000000002" as UUID;
const NO2 = "00000000-0000-0000-0000-000000000003" as UUID;
const GAS = "00000000-0000-0000-0000-0000000000aa" as UUID;

const reaction = (overrides: Partial<Reaction>): Reaction => ({
  id: "00000000-0000-0000-0000-0000000000r1" as UUID,
  name: "R1",
  description: "",
  type: "ARRHENIUS",
  reactants: [
    { speciesId: NO, coefficient: 1 },
    { speciesId: O3, coefficient: 1 },
  ],
  products: [{ speciesId: NO2, coefficient: 1 }],
  attributes: {},
  gasPhaseId: GAS,
  ...overrides,
});

const family = (reactions: Array<Reaction> = []): Family =>
  ({
    id: "fam-1" as UUID,
    name: "Test",
    description: "",
    isPublic: false,
    species: [
      { id: NO, name: "NO", description: "" },
      { id: O3, name: "O3", description: "" },
      { id: NO2, name: "NO2", description: "" },
    ],
    phases: [
      { id: GAS, name: "gas", description: "", speciesIds: [NO, O3, NO2] },
    ],
    reactions,
    mechanisms: [],
  }) as Family;

const SI = { ...defaultRateUnitsByType, ARRHENIUS: "SI" as const };

/** Gives the cell of a row by the start of its header. */
const cell = (rows: string[][], row: number, header: string) =>
  rows[row][rows[0].findIndex((h) => h.startsWith(header))];

describe("reactionsToCsvRows", () => {
  it("has one column for each parameter, with the unit in the header", () => {
    const [header] = reactionsToCsvRows(family(), SI);
    expect(header).toContain("C.K");
    expect(header).toContain("E.Pa-1");
    expect(header).toContain("tunneling C.K3");
    expect(header).toContain("troe k0A.(cm3 molecule-1)^(n) s-1");
    expect(header).toContain("ternary kinfA.(cm3 molecule-1)^(n-2) s-1");
  });

  it("writes the rate constant in the display unit of the user", () => {
    const value = 2e-12 * 1e-6 * AVOGADRO_CONSTANT; // 2e-12 cm3 molecule-1 s-1 in SI
    const rows = reactionsToCsvRows(
      family([reaction({ attributes: { A: { value } } })]),
      defaultRateUnitsByType,
    );
    expect(rows[0]).toContain("A.(cm3 molecule-1)^(n-1) s-1");
    expect(Number(cell(rows, 1, "A."))).toBeCloseTo(2e-12, 20);

    const siRows = reactionsToCsvRows(
      family([reaction({ attributes: { A: { value } } })]),
      {
        ...defaultRateUnitsByType,
        ARRHENIUS: "SI",
        TAYLOR_SERIES: "SI",
        TUNNELING: "SI",
      },
    );
    expect(siRows[0]).toContain("A.(m3 mol-1)^(n-1) s-1");
    expect(Number(cell(siRows, 1, "A."))).toBeCloseTo(value, 6);
  });

  it("uses SI when the types of a column have different display units", () => {
    const [header] = reactionsToCsvRows(family(), SI);
    // A is for Arrhenius (SI here), Taylor series, and tunneling (Molecule).
    expect(header).toContain("A.(m3 mol-1)^(n-1) s-1");
  });

  it("writes the equation, the phase, and only the stored one of Ea and C", () => {
    const rows = reactionsToCsvRows(
      family([
        reaction({
          reactants: [
            { speciesId: NO, coefficient: 2 },
            { speciesId: O3, coefficient: 1 },
          ],
          attributes: { Ea: { value: 1e-20 }, C: { value: 5 } },
        }),
      ]),
      SI,
    );
    expect(cell(rows, 1, "equation")).toBe("2 NO + O3 -> NO2");
    expect(cell(rows, 1, "gasPhase")).toBe("gas");
    expect(cell(rows, 1, "Ea.J")).toBe("1e-20");
    expect(cell(rows, 1, "C.K")).toBe("");
  });
});

describe("parseReactionCsv", () => {
  it("gives back the same reactions after an export and an import", () => {
    const original = family([
      reaction({
        attributes: { A: { value: 1.2e6 }, C: { value: -500 } },
      }),
      reaction({
        id: "00000000-0000-0000-0000-0000000000r2" as UUID,
        name: "R2",
        type: "TROE",
        reactants: [{ speciesId: NO, coefficient: 1 }],
        attributes: {
          k0A: { value: 3e3 },
          kinfA: { value: 7 },
          Fc: { value: 0.6 },
        },
      }),
    ]);
    const rows = reactionsToCsvRows(original, defaultRateUnitsByType);
    const imported = parseReactionCsv(rows, family());

    const r1 = imported.reactions.find((r) => r.name === "R1")!;
    expect(r1.attributes.A.value).toBeCloseTo(1.2e6, 3);
    expect(r1.attributes.C.value).toBe(-500);
    expect(r1.attributes.Ea).toBeUndefined();
    expect(r1.reactants.map((r) => r.speciesId)).toEqual([NO, O3]);
    expect(r1.gasPhaseId).toBe(GAS);

    const r2 = imported.reactions.find((r) => r.name === "R2")!;
    expect(r2.type).toBe("TROE");
    expect(r2.attributes.k0A.value).toBeCloseTo(3e3, 6);
    expect(r2.attributes.kinfA.value).toBeCloseTo(7, 9);
    expect(r2.attributes.Fc.value).toBe(0.6);
  });

  it("reads the unit from the header, not from the settings", () => {
    const rows = [
      ["type", "equation", "A.(cm3 molecule-1)^(n-1) s-1"],
      ["ARRHENIUS", "NO + O3 -> NO2", "2e-12"],
    ];
    const imported = parseReactionCsv(rows, family());
    expect(imported.reactions[0].attributes.A.value).toBeCloseTo(
      2e-12 * 1e-6 * AVOGADRO_CONSTANT,
      9,
    );
  });

  it("updates the reaction with the same name, and adds missing species and phases", () => {
    const rows = [
      ["name", "type", "gasPhase", "equation", "C.K"],
      ["R1", "ARRHENIUS", "gas", "NO + O3 -> NO2", "-100"],
      ["", "ARRHENIUS", "aqueous", "OH + NO2 -> HNO3", ""],
    ];
    const imported = parseReactionCsv(rows, family([reaction({})]));
    expect(imported.reactions).toHaveLength(2);
    expect(imported.reactions[0].attributes.C.value).toBe(-100);
    expect(imported.species.map((s) => s.name)).toEqual([
      "NO",
      "O3",
      "NO2",
      "OH",
      "HNO3",
    ]);
    const aqueous = imported.phases.find((p) => p.name === "aqueous")!;
    expect(aqueous.speciesIds).toHaveLength(3);
  });

  it("puts a row with no phase and its new species in the gas phase", () => {
    const rows = [
      ["type", "equation"],
      ["ARRHENIUS", "OH + NO2 -> HNO3"],
    ];
    const imported = parseReactionCsv(rows, family());
    expect(imported.reactions[0].gasPhaseId).toBe(GAS);
    const ids = imported.species
      .filter((s) => ["OH", "HNO3"].includes(s.name))
      .map((s) => s.id);
    expect(imported.phases[0].speciesIds).toEqual(expect.arrayContaining(ids));
  });

  it("leaves a row with no phase without a phase when there is no gas phase", () => {
    const rows = [
      ["type", "equation"],
      ["ARRHENIUS", "NO + O3 -> NO2"],
    ];
    const noPhases = { ...family(), phases: [] } as Family;
    const imported = parseReactionCsv(rows, noPhases);
    expect(imported.reactions[0].gasPhaseId).toBeUndefined();
    expect(imported.phases).toEqual([]);
  });

  it("reads coefficients, branches, and Taylor coefficients", () => {
    const rows = [
      ["type", "equation", "taylorCoefficients"],
      ["TAYLOR_SERIES", "1.5 NO -> 0.5 NO2.(b1) + O3", "1 2 3"],
    ];
    const r = parseReactionCsv(rows, family()).reactions[0];
    expect(r.reactants).toEqual([{ speciesId: NO, coefficient: 1.5 }]);
    expect(r.products).toEqual([
      { speciesId: NO2, coefficient: 0.5, branch: "b1" },
      { speciesId: O3, coefficient: 1 },
    ]);
    expect(r.attributes.taylorCoefficients.value).toEqual([1, 2, 3]);
  });

  it("throws with the row and the column of a problem", () => {
    const header = ["type", "equation", "C.K", "Ea.J", "troe k0A"];
    expect(() =>
      parseReactionCsv(
        [header, ["ARRHENIUS", "NO -> NO2", "abc", "", ""]],
        family(),
      ),
    ).toThrow('Row 2, column "C": "abc" is not a number.');
    expect(() =>
      parseReactionCsv(
        [header, ["ARRHENIUS", "NO -> NO2", "1", "2", ""]],
        family(),
      ),
    ).toThrow("Row 2: give Ea or C, not both.");
    expect(() =>
      parseReactionCsv(
        [header, ["ARRHENIUS", "NO -> NO2", "", "", "5"]],
        family(),
      ),
    ).toThrow(
      'Row 2, column "troe k0A": the column is not for ARRHENIUS reactions.',
    );
    expect(() =>
      parseReactionCsv([header, ["FOO", "NO -> NO2", "", "", ""]], family()),
    ).toThrow('Row 2: "FOO" is not a reaction type.');
    expect(() =>
      parseReactionCsv([header, ["ARRHENIUS", "NO NO2", "", "", ""]], family()),
    ).toThrow('Row 2: the equation must have "->".');
    expect(() =>
      parseReactionCsv(
        [
          ["name", "type", "equation"],
          ["R1", "ARRHENIUS", "NO -> NO2"],
          ["R1", "ARRHENIUS", "O3 -> NO2"],
        ],
        family(),
      ),
    ).toThrow('Row 3: the name "R1" is repeated.');
    expect(() => parseReactionCsv([["type", "color"]], family())).toThrow(
      'The column "color" is not known.',
    );
    expect(() => parseReactionCsv([["type"]], family())).toThrow(
      'The column "equation" is missing.',
    );
  });
});
