import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  parseCSVRows,
  parseCSVText,
  processCSVType,
  toCSVText,
} from "../src/helpers/importExportHelpers";
import { Family, SpeciesTypeMap } from "../src/types/chemistryModels";

const family = (overrides: Partial<Family> = {}): Family =>
  ({
    id: "fam-1" as UUID,
    name: "Test",
    description: "",
    isPublic: false,
    species: [],
    reactions: [],
    phases: [],
    mechanisms: [],
    ...overrides,
  }) as Family;

const speciesHeader = [
  "name",
  "description",
  "molecularWeight",
  "isThirdBody",
  "absoluteTolerance",
  "constantConcentration",
  "constantMixingRatio",
  "otherProperties",
];

describe("parseCSVText and toCSVText", () => {
  it("splits plain cells and rows", () => {
    expect(parseCSVText("a,b\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps commas, line breaks, and quotes inside quoted cells", () => {
    expect(parseCSVText('"a,b","line1\nline2","say ""hi"""')).toEqual([
      ["a,b", "line1\nline2", 'say "hi"'],
    ]);
  });

  it("keeps empty cells, also at the start of a row", () => {
    expect(parseCSVText("a,,c\r\n,,")).toEqual([
      ["a", "", "c"],
      ["", "", ""],
    ]);
  });

  it("gives back the same rows after a write and a read", () => {
    const rows = [
      ["name", "otherProperties"],
      ["O3", '{"__note":"a, \\"b\\""}'],
      ["NO2", ""],
    ];
    expect(parseCSVText(toCSVText(rows))).toEqual(rows);
  });
});

describe("processCSVType", () => {
  it("keeps text for a string column", () => {
    expect(processCSVType("O3", new Set(["string"] as const))).toBe("O3");
  });

  it("reads numbers, booleans, and objects as JSON", () => {
    expect(processCSVType("48.0", new Set(["number"] as const))).toBe(48);
    expect(processCSVType("true", new Set(["boolean"] as const))).toBe(true);
    expect(
      processCSVType('{"__a":1}', new Set(["object", "undefined"] as const)),
    ).toEqual({ __a: 1 });
  });

  it("gives undefined for an empty cell in an optional column", () => {
    expect(
      processCSVType("", new Set(["number", "undefined"] as const)),
    ).toBeUndefined();
  });

  it("throws for a wrong type", () => {
    expect(() => processCSVType("abc", new Set(["number"] as const))).toThrow(
      /is not of type/,
    );
    expect(() => processCSVType("true", new Set(["number"] as const))).toThrow(
      /is not of type/,
    );
  });
});

describe("parseCSVRows with species", () => {
  it("makes species from the rows", () => {
    const species = parseCSVRows(
      SpeciesTypeMap,
      [speciesHeader, ["O3", "Ozone", "48", "false", "", "", "", ""]],
      family(),
    );
    expect(species).toHaveLength(1);
    expect(species[0]).toMatchObject({
      name: "O3",
      description: "Ozone",
      molecularWeight: 48,
      isThirdBody: false,
    });
    expect(species[0].id).toBeTruthy();
  });

  it("ignores the unit after the dot in a header", () => {
    const species = parseCSVRows(
      SpeciesTypeMap,
      [
        ["name", "description", "molecularWeight.kg mol-1"],
        ["O3", "", "0.048"],
      ],
      family(),
    );
    expect(species[0].molecularWeight).toBe(0.048);
  });

  it("keeps the id of a species that is already in the family", () => {
    const existingId = "11111111-1111-1111-1111-111111111111" as UUID;
    const species = parseCSVRows(
      SpeciesTypeMap,
      [
        ["name", "description"],
        ["O3", ""],
      ],
      family({ species: [{ id: existingId, name: "O3", description: "" }] }),
    );
    expect(species[0].id).toBe(existingId);
  });

  it("accepts a file without the optional columns", () => {
    const species = parseCSVRows(
      SpeciesTypeMap,
      [
        ["name", "description"],
        ["O3", ""],
      ],
      family(),
    );
    expect(species[0].name).toBe("O3");
  });

  it("throws for an unknown or a repeated header", () => {
    expect(() =>
      parseCSVRows(SpeciesTypeMap, [
        ["name", "color"],
        ["O3", "blue"],
      ]),
    ).toThrow(/"color" is duplicated or is not in/);
    expect(() =>
      parseCSVRows(SpeciesTypeMap, [
        ["name", "name"],
        ["O3", "O3"],
      ]),
    ).toThrow(/"name" is duplicated/);
  });

  it("throws when a name is repeated in the file", () => {
    expect(() =>
      parseCSVRows(
        SpeciesTypeMap,
        [
          ["name", "description"],
          ["O3", ""],
          ["O3", ""],
        ],
        family(),
      ),
    ).toThrow('Row 3: the name "O3" is repeated.');
  });

  it("throws when a required header is missing", () => {
    expect(() =>
      parseCSVRows(SpeciesTypeMap, [["description"], ["Ozone"]]),
    ).toThrow(/not enough headers/);
  });

  it("throws when a row has a different number of cells than the header", () => {
    expect(() =>
      parseCSVRows(SpeciesTypeMap, [["name", "description"], ["O3"]]),
    ).toThrow(/column length does not match headers/);
  });
});
