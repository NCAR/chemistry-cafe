import { describe, expect, it } from "vitest";
import {
  buildExportModel,
  byGroup,
  formatNumber,
  property,
  rateParameter,
} from "../src/exportFormats/shared/exportModel";
import { buildExportFamily } from "./fixtures/exportFixture";

const model = () => {
  const { family, mechanism } = buildExportFamily();
  return buildExportModel(mechanism, family);
};

const reaction = (name: string) =>
  model().reactions.find((r) => r.name === name)!;

describe("buildExportModel", () => {
  it("lists the species with their formula and properties", () => {
    const m = model();
    expect(m.name).toBe("Chapman");
    expect(m.familyName).toBe("Test family");
    const o3 = m.species.find((s) => s.name === "O3")!;
    expect(o3.formula).toBe("O3");
    expect(property(o3.properties, "cam_chem", "solve")).toBe("implicit");
    expect(property(m.properties, "cam_chem", "fixed")).toEqual(["N2"]);
  });

  it("gives the reactants and products of each reaction type", () => {
    expect(reaction("jo3_a")).toMatchObject({
      index: 1,
      type: "PHOTOLYSIS",
      reactants: [{ name: "O3", coefficient: 1 }],
      products: [
        { name: "O1D", coefficient: 1 },
        { name: "O2", coefficient: 1 },
      ],
    });
    expect(reaction("N2O5_aer")).toMatchObject({
      reactants: [{ name: "NO2", coefficient: 1 }],
      products: [{ name: "NO", coefficient: 2 }],
    });
    expect(reaction("usr_CO_OH").products).toEqual([
      { name: "CO2", coefficient: 0.5 },
    ]);
  });

  it("gives the reaction group", () => {
    expect(reaction("NO_O3").group).toEqual({
      name: "odd-oxygen",
      sortOrder: 1,
    });
    expect(reaction("jo3_a").group).toBeNull();
  });
});

describe("rateParameter", () => {
  it("converts the parameters with a concentration unit to molecule units", () => {
    expect(rateParameter(reaction("NO_O3"), "A")).toBe(3e-12);
    expect(rateParameter(reaction("O_O2_M"), "A")).toBe(6e-34);
    expect(rateParameter(reaction("NO_O_M"), "k0_A")).toBe(9.1e-32);
    expect(rateParameter(reaction("NO_O_M"), "kinf_A")).toBe(3e-11);
  });

  it("gives the other parameters as they are", () => {
    expect(rateParameter(reaction("NO_O3"), "C")).toBe(-1500);
    expect(rateParameter(reaction("O_O2_M"), "B")).toBe(-2.4);
    expect(rateParameter(reaction("NO_O_M"), "Fc")).toBe(0.6);
    expect(rateParameter(reaction("NO_O3"), "missing", 7)).toBe(7);
  });
});

describe("byGroup", () => {
  it("puts the grouped reactions first, in the order of the groups", () => {
    const names = [...model().reactions].sort(byGroup).map((r) => r.name);
    expect(names).toEqual([
      "NO_O3",
      "O_O2_M",
      "NO_O_M",
      "jo3_a",
      "usr_CO_OH",
      "N2O5_aer",
    ]);
  });
});

describe("formatNumber", () => {
  it("writes integers, small numbers and large numbers", () => {
    expect(formatNumber(300)).toBe("300");
    expect(formatNumber(-1500)).toBe("-1500");
    expect(formatNumber(0.6)).toBe("0.6");
    expect(formatNumber(3e-12)).toBe("3e-12");
    expect(formatNumber(1.234567e-11)).toBe("1.23457e-11");
    expect(formatNumber(6.02e23)).toBe("6.02e23");
  });
});
