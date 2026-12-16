import { UUID } from "crypto";
import {
  Family,
  Phase,
  Product,
  Reactant,
  Reaction,
  Species,
} from "../types/chemistryModels";
import { mechanismSubset } from "./startFromVersion";
import {
  defaultRateUnitsByType,
  parameterOrder,
  rateUnitLabel,
  RateUnitsByType,
  rateUnitsFor,
  roundDisplayValue,
  toDisplayValue,
} from "./rateUnits";

// Compares two mechanisms of one family. A side is a live mechanism or the
// frozen mechanism of a verified version. Two items are the same item when:
// 1. they have the same link: a frozen item links to its live item with
//    sourceObjectId, and a live item is its own link;
// 2. species and phases: they have the same name;
// 3. reactions: they have the same type and the same equation, and then
//    the same name when two reactions have the same equation.

/** One side of a comparison: a family, or a frozen family version, and a mechanism of it. */
export type CompareSide = { family: Family; mechanismId: UUID };

export type CompareStatus = "onlyA" | "onlyB" | "changed" | "same";

/** A field that has a different value in A and in B. */
export type FieldChange = { field: string; a: string; b: string };

export type ComparedItem<T> = {
  status: CompareStatus;
  a?: T;
  b?: T;
  /** The text that names the item: its name, or the equation of a reaction. */
  label: string;
  changes: Array<FieldChange>;
};

export type MechanismComparison = {
  species: Array<ComparedItem<Species>>;
  phases: Array<ComparedItem<Phase>>;
  reactions: Array<ComparedItem<Reaction>>;
};

export type CompareOptions = {
  /** Matches names when only their case is different, for example "OH" and "oh". */
  ignoreCase?: boolean;
  /** The display units of the rate parameters. */
  rateUnits?: RateUnitsByType;
};

type Item = { id: UUID; sourceObjectId?: UUID | null };
type ReactionComponent = Reactant | Product;

/** The link of an item: the live item that it comes from, or itself. */
const linkOf = (item: Item) => item.sourceObjectId ?? item.id;

/**
 * Pairs the items of A with the items of B. Each key function is one match
 * step. A step uses only the items that the steps before it did not pair.
 * The pairs come in the order of A, then the items that are only in B.
 */
export function matchItems<T>(
  as: Array<T>,
  bs: Array<T>,
  keys: Array<(item: T) => string | undefined>,
): Array<[T | undefined, T | undefined]> {
  const partner = new Map<T, T>();
  const pairedB = new Set<T>();
  for (const key of keys) {
    const waiting = new Map<string, Array<T>>();
    for (const b of bs) {
      if (pairedB.has(b)) continue;
      const k = key(b);
      if (k === undefined) continue;
      waiting.set(k, [...(waiting.get(k) ?? []), b]);
    }
    for (const a of as) {
      if (partner.has(a)) continue;
      const k = key(a);
      const b = k === undefined ? undefined : waiting.get(k)?.shift();
      if (b === undefined) continue;
      partner.set(a, b);
      pairedB.add(b);
    }
  }
  return [
    ...as.map((a): [T | undefined, T | undefined] => [a, partner.get(a)]),
    ...bs
      .filter((b) => !pairedB.has(b))
      .map((b): [T | undefined, T | undefined] => [undefined, b]),
  ];
}

/** Gives a value as text. An empty value gives "". */
const text = (value: unknown): string => {
  if (value === undefined || value === null) return "";
  if (typeof value === "number") return String(roundDisplayValue(value));
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.map(text).join(", ");
  return JSON.stringify(value);
};

/** Adds one field for each key of the other properties. */
const withOtherProperties = (
  fields: Record<string, string>,
  otherProperties: Record<string, unknown> | undefined,
) => {
  for (const [key, value] of Object.entries(otherProperties ?? {})) {
    fields[`otherProperties.${key}`] = text(value);
  }
  return fields;
};

/** Gives the fields that are different. A field that only one side has counts too. */
const changesOf = (
  a: Record<string, string>,
  b: Record<string, string>,
): Array<FieldChange> => {
  const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return fields
    .filter((field) => (a[field] ?? "") !== (b[field] ?? ""))
    .map((field) => ({ field, a: a[field] ?? "", b: b[field] ?? "" }));
};

/** The items that one mechanism uses, with name lookups. */
const sideItems = (side: CompareSide) => {
  const subset = mechanismSubset(side.family, side.mechanismId);
  const speciesName = new Map<string, string>(
    subset.species.map((s) => [s.id, s.name]),
  );
  const phaseName = new Map<string, string>(
    subset.phases.map((p) => [p.id, p.name]),
  );
  return {
    species: subset.species,
    phases: subset.phases,
    reactions: subset.reactions,
    speciesName: (id: string | undefined | null) =>
      id ? (speciesName.get(id) ?? "<unknown>") : "",
    phaseName: (id: string | undefined | null) =>
      id ? (phaseName.get(id) ?? "<unknown>") : "",
  };
};
type SideItems = ReturnType<typeof sideItems>;

const speciesFields = (s: Species) =>
  withOtherProperties(
    {
      name: s.name,
      description: text(s.description),
      isThirdBody: text(s.isThirdBody ?? false),
      molecularWeight: text(s.molecularWeight),
      absoluteTolerance: text(s.absoluteTolerance),
      constantConcentration: text(s.constantConcentration),
      constantMixingRatio: text(s.constantMixingRatio),
    },
    s.otherProperties,
  );

const phaseFields = (p: Phase, side: SideItems) => {
  const fields: Record<string, string> = {
    name: p.name,
    description: text(p.description),
    species: p.speciesIds
      .map((id) => side.speciesName(id))
      .sort()
      .join(", "),
  };
  for (const [id, value] of Object.entries(p.diffusionCoefficients ?? {})) {
    fields[`diffusion coefficient of ${side.speciesName(id)}`] = text(value);
  }
  for (const [id, value] of Object.entries(p.densities ?? {})) {
    fields[`density of ${side.speciesName(id)}`] = text(value);
  }
  return withOtherProperties(fields, p.otherProperties);
};

/** Gives one term of an equation, for example "2 NO2" or "NO2.(b1)". */
const term = (c: ReactionComponent, side: SideItems) => {
  const branch = "branch" in c && c.branch ? `.(${c.branch})` : "";
  const coefficient = Number(c.coefficient) === 1 ? "" : `${c.coefficient} `;
  return `${coefficient}${side.speciesName(c.speciesId)}${branch}`;
};

/** Gives the equation of a reaction with the names of its species. */
export const equationOf = (r: Reaction, side: SideItems) => {
  const reactants =
    r.reactants.length > 0
      ? r.reactants.map((c) => term(c, side))
      : r.gasPhaseSpeciesId
        ? [side.speciesName(r.gasPhaseSpeciesId)]
        : [];
  const products = r.products.map((c) => term(c, side));
  return `${reactants.join(" + ")} -> ${products.join(" + ")}`;
};

const reactionFields = (
  r: Reaction,
  side: SideItems,
  units: RateUnitsByType,
) => {
  const fields: Record<string, string> = {
    name: r.name ?? "",
    description: text(r.description),
    type: r.type,
    equation: equationOf(r, side),
    phase: side.phaseName(r.gasPhaseId),
    "gas-phase species": side.speciesName(r.gasPhaseSpeciesId),
  };
  const display = rateUnitsFor(units, r.type);
  for (const [key, attribute] of Object.entries(r.attributes ?? {})) {
    const value = attribute?.value;
    const order = parameterOrder(r.type, key, r.reactants);
    fields[key] =
      typeof value === "number" && order !== null
        ? `${roundDisplayValue(toDisplayValue(value, display, order))} ${rateUnitLabel(display, order)}`
        : text(value);
  }
  return withOtherProperties(fields, r.otherProperties);
};

/**
 * Gives the key of a reaction for the match by equation. The order of the
 * terms does not matter.
 */
const equationKey = (r: Reaction, side: SideItems, ignoreCase: boolean) => {
  const terms = (list: Array<ReactionComponent>) =>
    list
      .map((c) => term(c, side))
      .map((t) => (ignoreCase ? t.toLowerCase() : t))
      .sort()
      .join(" + ");
  const gasSpecies = side.speciesName(r.gasPhaseSpeciesId);
  return [
    r.type,
    terms(r.reactants),
    terms(r.products),
    ignoreCase ? gasSpecies.toLowerCase() : gasSpecies,
  ].join("|");
};

const compareItems = <T>(
  pairs: Array<[T | undefined, T | undefined]>,
  fieldsA: (item: T) => Record<string, string>,
  fieldsB: (item: T) => Record<string, string>,
  label: (fields: Record<string, string>) => string,
): Array<ComparedItem<T>> =>
  pairs.map(([a, b]) => {
    if (a === undefined) {
      return { status: "onlyB", b, label: label(fieldsB(b!)), changes: [] };
    }
    if (b === undefined) {
      return { status: "onlyA", a, label: label(fieldsA(a)), changes: [] };
    }
    const fa = fieldsA(a);
    const changes = changesOf(fa, fieldsB(b));
    return {
      status: changes.length > 0 ? "changed" : "same",
      a,
      b,
      label: label(fa),
      changes,
    };
  });

/** Compares the species, phases, and reactions of two mechanisms. */
export function compareMechanisms(
  sideA: CompareSide,
  sideB: CompareSide,
  options: CompareOptions = {},
): MechanismComparison {
  const ignoreCase = options.ignoreCase ?? false;
  const units = options.rateUnits ?? defaultRateUnitsByType;
  const a = sideItems(sideA);
  const b = sideItems(sideB);
  const name = (value: string) => (ignoreCase ? value.toLowerCase() : value);

  const species = compareItems(
    matchItems(a.species, b.species, [linkOf, (s) => name(s.name)]),
    speciesFields,
    speciesFields,
    (f) => f.name,
  );
  const phases = compareItems(
    matchItems(a.phases, b.phases, [linkOf, (p) => name(p.name)]),
    (p) => phaseFields(p, a),
    (p) => phaseFields(p, b),
    (f) => f.name,
  );

  // The side of a reaction is known from the list that it is in.
  const inA = new Set<Reaction>(a.reactions);
  const sideOf = (r: Reaction) => (inA.has(r) ? a : b);
  const reactions = compareItems(
    matchItems(a.reactions, b.reactions, [
      linkOf,
      (r) => `${equationKey(r, sideOf(r), ignoreCase)}|${name(r.name ?? "")}`,
      (r) => equationKey(r, sideOf(r), ignoreCase),
    ]),
    (r) => reactionFields(r, a, units),
    (r) => reactionFields(r, b, units),
    (f) => (f.name ? `${f.equation} (${f.name})` : f.equation),
  );

  return { species, phases, reactions };
}

/** Counts the items of each status. */
export const countByStatus = (
  items: Array<ComparedItem<unknown>>,
): Record<CompareStatus, number> => {
  const counts: Record<CompareStatus, number> = {
    onlyA: 0,
    onlyB: 0,
    changed: 0,
    same: 0,
  };
  for (const item of items) counts[item.status] += 1;
  return counts;
};
