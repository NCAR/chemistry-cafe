import { initModule } from "@ncar/musica";
import { Family, Mechanism } from "../types/chemistryModels";
import { mechanismItems, toMusicaMechanism } from "./musicaAdapter";

/** The kinds of items that a validator message can point to. */
export type IssueItemKind = "species" | "phase" | "reaction";

/**
 * The item that causes a validator message, and the part of the item when the
 * validator gives it.
 */
export type IssueTarget = {
  kind: IssueItemKind;
  /** The ID of the species, phase, or reaction. */
  id: string;
  /**
   * The key in the item that has the problem, for example "products",
   * "gas phase", or "species". It is undefined when the message is about the
   * whole item.
   */
  field?: string;
  /** The species that the problem part names, if it names one. */
  speciesId?: string;
};

/** A validator message and the item that causes it. */
export type ValidationIssue = {
  message: string;
  mechanismId: string;
  mechanismName: string;
  /** Undefined when the message is not about one item. */
  target?: IssueTarget;
};

const sectionKinds: Record<string, IssueItemKind> = {
  species: "species",
  phases: "phase",
  reactions: "reaction",
};

/** Gives the keys of a JSON Pointer (RFC 6901), with "~1" and "~0" undone. */
const pointerKeys = (path: string): string[] =>
  path
    .split("/")
    .slice(1)
    .map((key) => key.replace(/~1/g, "/").replace(/~0/g, "~"));

/** Gives the value at the keys of a JSON Pointer, or undefined. */
const valueAt = (json: unknown, keys: string[]): unknown =>
  keys.reduce<unknown>(
    (value, key) =>
      value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)[key]
        : undefined,
    json,
  );

/** Gives the name that a reference in the JSON gives: "A" or { name: "A" }. */
const nameOf = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const name = record["name"] ?? record["species name"];
    return typeof name === "string" ? name : undefined;
  }
  return undefined;
};

/**
 * Finds the item and the part of the item that a path of the validator points
 * to, for example "/reactions/3/products/0" is the first product of the fourth
 * reaction of the mechanism.
 * @param json The JSON of the mechanism that the validator checked
 * @returns The target, or undefined when the path is not in an item
 */
export function targetOfPath(
  mechanism: Mechanism,
  family: Family,
  json: unknown,
  path: string | null | undefined,
): IssueTarget | undefined {
  if (!path) return undefined;
  const keys = pointerKeys(path);
  const kind = sectionKinds[keys[0]];
  const index = Number(keys[1]);
  if (!kind || !Number.isInteger(index)) return undefined;

  const items = mechanismItems(mechanism, family);
  const item =
    kind === "species"
      ? items.species[index]
      : kind === "phase"
        ? items.phases[index]
        : items.reactions[index];
  if (!item) return undefined;

  const target: IssueTarget = { kind, id: item.id };
  if (keys.length > 2) {
    target.field = keys[2];
    // A reference below the item names a species, except the gas phase of a
    // reaction, which names a phase.
    if (target.field !== "gas phase") {
      const name = nameOf(valueAt(json, keys));
      target.speciesId = family.species.find((s) => s.name === name)?.id;
    }
  }
  return target;
}

/**
 * Checks a mechanism with the musica (MechanismConfiguration) validator.
 * @param mechanism Mechanism to check
 * @param family Family mechanism is in
 * @returns The problems. The list is empty when the mechanism is valid.
 */
export const validateMechanism = async (
  mechanism: Mechanism,
  family: Family,
): Promise<ValidationIssue[]> => {
  await initModule();
  const about = { mechanismId: mechanism.id, mechanismName: mechanism.name };
  try {
    const musicaMechanism = toMusicaMechanism(mechanism, family);
    const json = musicaMechanism.getJSON();
    return musicaMechanism
      .validate()
      .map((error: { message: string; path?: string | null }) => ({
        ...about,
        // The validator checks one line of JSON, so the ":line:column error:"
        // prefix does not help the user.
        message: error.message.replace(/^:\d+:\d+ error: /, ""),
        target: targetOfPath(mechanism, family, json, error.path),
      }));
  } catch (e) {
    return [{ ...about, message: e instanceof Error ? e.message : String(e) }];
  }
};

// The last result of each mechanism, with the family items that the result
// depends on. An edit replaces the edited item with a new object, so the same
// objects mean the same result. A large family has many mechanisms, and the
// musica validator takes most of the time of a check.
type CachedResult = { items: Array<unknown>; issues: ValidationIssue[] };
const resultCache = new WeakMap<Mechanism, CachedResult>();

/**
 * Gives the family items that the check of a mechanism uses: its species,
 * phases, and reactions, and the species and gas phases that its reactions
 * name.
 */
function itemsOfMechanism(mechanism: Mechanism, family: Family) {
  const reactionIds = new Set<string>(mechanism.reactionIds);
  const reactions = family.reactions.filter((r) => reactionIds.has(r.id));
  const speciesIds = new Set<string>(mechanism.speciesIds);
  // The check also uses the gas phase of each reaction, which need not be a
  // phase of the mechanism.
  const phaseIds = new Set<string>(mechanism.phaseIds);
  for (const reaction of reactions) {
    for (const r of reaction.reactants) speciesIds.add(r.speciesId);
    for (const p of reaction.products) speciesIds.add(p.speciesId);
    if (reaction.gasPhaseSpeciesId) speciesIds.add(reaction.gasPhaseSpeciesId);
    if (reaction.gasPhaseId) phaseIds.add(reaction.gasPhaseId);
  }
  return [
    ...family.species.filter((s) => speciesIds.has(s.id)),
    ...family.phases.filter((p) => phaseIds.has(p.id)),
    ...reactions,
  ];
}

const sameItems = (a: Array<unknown>, b: Array<unknown>) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/** Lets the browser handle input and draw between two slow steps. */
const yieldToBrowser = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Checks each mechanism of a family. A mechanism whose items did not change
 * since the last check keeps its last result.
 * @param isCancelled When this gives true, the check stops and gives no result.
 * @returns The problems, or undefined when the check was cancelled.
 */
export async function validateFamily(
  family: Family,
): Promise<ValidationIssue[]>;
export async function validateFamily(
  family: Family,
  isCancelled: () => boolean,
): Promise<ValidationIssue[] | undefined>;
export async function validateFamily(
  family: Family,
  isCancelled: () => boolean = () => false,
): Promise<ValidationIssue[] | undefined> {
  const issues: ValidationIssue[] = [];
  for (const mechanism of family.mechanisms) {
    const items = itemsOfMechanism(mechanism, family);
    const cached = resultCache.get(mechanism);
    if (cached && sameItems(cached.items, items)) {
      issues.push(...cached.issues);
      continue;
    }
    // The validator blocks the page, so the page gets a turn before each
    // mechanism.
    await yieldToBrowser();
    if (isCancelled()) return undefined;
    const result = await validateMechanism(mechanism, family);
    resultCache.set(mechanism, { items, issues: result });
    issues.push(...result);
  }
  return issues;
}

/** Groups problems by the ID of the item that causes them. */
export const issuesByItem = (
  issues: ValidationIssue[],
): Map<string, ValidationIssue[]> => {
  const byItem = new Map<string, ValidationIssue[]>();
  for (const issue of issues) {
    if (!issue.target) continue;
    byItem.set(issue.target.id, [
      ...(byItem.get(issue.target.id) ?? []),
      issue,
    ]);
  }
  return byItem;
};

/** Counts the items of each kind that have at least one problem. */
export const countItemsWithIssues = (
  issues: ValidationIssue[],
): Record<IssueItemKind, number> => {
  const ids: Record<IssueItemKind, Set<string>> = {
    species: new Set(),
    phase: new Set(),
    reaction: new Set(),
  };
  for (const issue of issues) {
    if (issue.target) ids[issue.target.kind].add(issue.target.id);
  }
  return {
    species: ids.species.size,
    phase: ids.phase.size,
    reaction: ids.reaction.size,
  };
};
