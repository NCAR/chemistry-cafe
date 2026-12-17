import {
  Family,
  Mechanism,
  ReactionTypeName,
  Species,
} from "../../types/chemistryModels";
import {
  mechanismItems,
  serializeMechanism,
} from "../../helpers/musicaAdapter";
import { cFromEa } from "../../helpers/activationEnergy";
import {
  parameterOrder,
  roundDisplayValue,
  toDisplayValue,
} from "../../helpers/rateUnits";

// The text formats (LaTeX, KPP, CESM) read one mechanism in this form. The
// rate parameters come from the v1 serialization, so they are in SI units.
// rateParameter converts a parameter to the molecule units of the
// preprocessors: (cm3 molecule-1)^(order-1) s-1.

/** A species and its coefficient in a reaction. */
export type ExportComponent = { name: string; coefficient: number };

export type ExportReaction = {
  id: string;
  /** The position of the reaction in the mechanism, from 1. */
  index: number;
  /** The name of the reaction. It can be empty. */
  name: string;
  type: ReactionTypeName;
  reactants: ExportComponent[];
  products: ExportComponent[];
  /** The v1 object of the reaction. */
  v1: Record<string, unknown>;
  /** The other properties of the reaction, without the __ prefix. */
  properties: Record<string, unknown>;
  /** The reaction group, or null. */
  group: { name: string; sortOrder: number } | null;
};

export type ExportSpecies = {
  id: string;
  name: string;
  /** The chemical formula, from the "formula" property. */
  formula?: string;
  /** The molecular weight, in kg mol-1. */
  molecularWeight?: number;
  description?: string;
  properties: Record<string, unknown>;
};

export type ExportModel = {
  name: string;
  description: string | null;
  familyName: string;
  species: ExportSpecies[];
  /**
   * All species of the family. A format can need a species that is not in
   * the mechanism, such as a species of a CESM species set (externals).
   */
  familySpecies: ExportSpecies[];
  reactions: ExportReaction[];
  /** The other properties of the mechanism, without the __ prefix. */
  properties: Record<string, unknown>;
  /** The species names of each species group of the family. */
  speciesGroups: Map<string, string[]>;
};

const components = (value: unknown): ExportComponent[] =>
  Array.isArray(value)
    ? value.map((c: { name: string; coefficient?: number }) => ({
        name: c.name,
        coefficient: c.coefficient ?? 1,
      }))
    : [];

/** Gives the reactants and products of a v1 reaction, for each type. */
const sides = (v1: Record<string, unknown>) => {
  switch (v1.type) {
    case "SURFACE":
      return {
        reactants: v1["gas-phase species"]
          ? [{ name: String(v1["gas-phase species"]), coefficient: 1 }]
          : [],
        products: components(v1["gas-phase products"]),
      };
    case "BRANCHED_NO_RO2":
      return {
        reactants: components(v1.reactants),
        products: [
          ...components(v1["nitrate products"]),
          ...components(v1["alkoxy products"]),
        ],
      };
    default:
      return {
        reactants: components(v1.reactants),
        products: components(v1.products),
      };
  }
};

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const exportSpecies = (s: Species): ExportSpecies => ({
  id: s.id,
  name: s.name,
  formula:
    typeof s.otherProperties?.formula === "string"
      ? s.otherProperties.formula
      : undefined,
  molecularWeight: s.molecularWeight,
  description: s.description ?? undefined,
  properties: record(s.otherProperties),
});

/** Builds the export model of one mechanism of a family. */
export const buildExportModel = (
  mechanism: Mechanism,
  family: Family,
): ExportModel => {
  const items = mechanismItems(mechanism, family);
  const v1 = serializeMechanism(mechanism, family) as {
    reactions: Array<Record<string, unknown>>;
  };
  const groups = new Map(
    (family.reactionGroups ?? []).map((g) => [
      g.id as string,
      { name: g.name, sortOrder: g.sortOrder ?? Number.MAX_SAFE_INTEGER },
    ]),
  );
  const speciesNames = new Map(family.species.map((s) => [s.id, s.name]));
  const speciesGroups = new Map(
    (family.speciesGroups ?? []).map((g) => [
      g.name,
      g.speciesIds
        .map((id) => speciesNames.get(id))
        .filter((n): n is string => !!n),
    ]),
  );

  return {
    name: mechanism.name,
    description: mechanism.description,
    familyName: family.name,
    species: items.species.map(exportSpecies),
    familySpecies: family.species.map(exportSpecies),
    // The serialization keeps the order of the items, so the v1 reaction of
    // each reaction has the same index.
    reactions: items.reactions.map((r, i) => {
      const reaction = v1.reactions[i];
      return {
        id: r.id,
        index: i + 1,
        name: r.name ?? "",
        type: r.type,
        ...sides(reaction),
        v1: reaction,
        properties: record(r.otherProperties),
        group: (r.reactionGroupId && groups.get(r.reactionGroupId)) || null,
      };
    }),
    properties: record(mechanism.otherProperties),
    speciesGroups,
  };
};

/** The v1 keys of the parameters that have a concentration unit. */
const unitKeys: Record<string, string> = {
  A: "A",
  X: "X",
  k0_A: "k0A",
  kinf_A: "kinfA",
  kint_A: "kintA",
};

/**
 * Gives a rate parameter of a reaction. A parameter with a concentration unit
 * is converted to molecule units. For Arrhenius and Taylor series reactions,
 * C comes from Ea when the reaction has Ea.
 */
export const rateParameter = (
  reaction: ExportReaction,
  key: string,
  fallback = 0,
): number => {
  if (key === "C" && typeof reaction.v1.Ea === "number") {
    return cFromEa(reaction.v1.Ea);
  }
  const raw = reaction.v1[key];
  const value = typeof raw === "number" ? raw : fallback;
  const order = unitKeys[key]
    ? parameterOrder(
        reaction.type,
        unitKeys[key],
        reaction.reactants.map((c) => ({
          speciesId: c.name as never,
          coefficient: c.coefficient,
        })),
      )
    : null;
  return order === null
    ? value
    : roundDisplayValue(toDisplayValue(value, "Molecule", order));
};

/** Gives a value of the other properties at a path of keys. */
export const property = (
  properties: Record<string, unknown>,
  ...path: string[]
): unknown =>
  path.reduce<unknown>(
    (value, key) =>
      typeof value === "object" && value !== null
        ? (value as Record<string, unknown>)[key]
        : undefined,
    properties,
  );

/** Sorts reactions by group order, then by group name, then by position. */
export const byGroup = (a: ExportReaction, b: ExportReaction) => {
  const ga = a.group;
  const gb = b.group;
  if (!ga || !gb) {
    if (ga !== gb) return ga ? -1 : 1;
    return a.index - b.index;
  }
  return (
    ga.sortOrder - gb.sortOrder ||
    ga.name.localeCompare(gb.name) ||
    a.index - b.index
  );
};

/**
 * Writes a number for a Fortran or a text file: an integer as an integer,
 * and other numbers with up to 6 significant digits in E notation when they
 * are very large or small.
 */
export const formatNumber = (value: number): string => {
  if (Number.isInteger(value) && Math.abs(value) < 1e6) return String(value);
  const abs = Math.abs(value);
  if (abs !== 0 && (abs < 1e-3 || abs >= 1e6)) {
    return value
      .toExponential(5)
      .replace(/\.?0+e/, "e")
      .replace("e+", "e");
  }
  return String(Number(value.toPrecision(6)));
};
