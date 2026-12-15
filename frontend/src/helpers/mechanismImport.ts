import { UUID } from "crypto";
import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  Species,
} from "../types/chemistryModels";
import { generateID } from "./localFamilies";

// The import adds one mechanism from a file to a family. The parser gives the
// mechanism as a family with one mechanism (see importMechanismFiles). This
// module finds the items that the target family already has, and adds the
// mechanism to the target family.

/** What the import does with an item that the family already has. */
export type ImportConflictMode = "reuse" | "replace";

export type ImportItemKind = "Mechanism" | "Species" | "Reaction" | "Phase";

export type ImportItemResult = "new" | "existing" | "replaced";

/** One row of the import preview. */
export type ImportPreviewRow = {
  kind: ImportItemKind;
  name: string;
  result: ImportItemResult;
  note?: string;
};

export type ImportPlan = {
  /** The name that the new mechanism gets in the family. */
  mechanismName: string;
  rows: ImportPreviewRow[];
  counts: Record<
    "species" | "reactions" | "phases",
    { new: number; existing: number }
  >;
};

/** The mechanism of a parsed file. The parser makes one mechanism. */
const importedMechanism = (imported: Family): Mechanism => {
  const mechanism = imported.mechanisms[0];
  if (!mechanism) {
    throw new Error("The file has no mechanism.");
  }
  return mechanism;
};

const nameMap = (family: Family) =>
  new Map(family.species.map((s) => [s.id as string, s.name]));

/** A text that is the same for two reactions with the same type, name and equation. */
const reactionKey = (reaction: Reaction, names: Map<string, string>) => {
  const side = (components: Reaction["reactants"]) =>
    components
      .map((c) => `${c.coefficient} ${names.get(c.speciesId) ?? c.speciesId}`)
      .sort()
      .join(" + ");
  return [
    reaction.type,
    reaction.name ?? "",
    side(reaction.reactants),
    side(reaction.products),
    reaction.gasPhaseSpeciesId
      ? (names.get(reaction.gasPhaseSpeciesId) ?? "")
      : "",
  ].join("|");
};

/**
 * Gives the fields of an item that the file defines. The parser gives null or
 * no value for a field that the file does not have, such as the description.
 */
const fieldsFromFile = <T extends object>(item: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(item).filter(
      ([, value]) => value !== null && value !== undefined,
    ),
  ) as Partial<T>;

/** Removes the IDs that come two times. A file can repeat a name. */
const unique = <T>(values: T[]) => [...new Set(values)];

/** Gives a name that no mechanism of the family has. */
const uniqueMechanismName = (family: Family | null, name: string) => {
  const used = new Set((family?.mechanisms ?? []).map((m) => m.name));
  if (!used.has(name)) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} (${n})`;
    if (!used.has(candidate)) return candidate;
  }
};

/** Finds the item of the target family that each imported item matches. */
const matchItems = (target: Family | null, imported: Family) => {
  const species = new Map<string, Species>();
  const reactions = new Map<string, Reaction>();
  const phases = new Map<string, Phase>();
  if (!target) return { species, reactions, phases };

  const speciesByName = new Map(target.species.map((s) => [s.name, s]));
  for (const s of imported.species) {
    const match = speciesByName.get(s.name);
    if (match) species.set(s.id, match);
  }
  const phasesByName = new Map(target.phases.map((p) => [p.name, p]));
  for (const p of imported.phases) {
    const match = phasesByName.get(p.name);
    if (match) phases.set(p.id, match);
  }
  const targetNames = nameMap(target);
  const reactionsByKey = new Map(
    target.reactions.map((r) => [reactionKey(r, targetNames), r]),
  );
  const importedNames = nameMap(imported);
  for (const r of imported.reactions) {
    const match = reactionsByKey.get(reactionKey(r, importedNames));
    if (match) reactions.set(r.id, match);
  }
  return { species, reactions, phases };
};

/**
 * Gives the preview of an import: the items that are new, and the items that
 * the family already has. A null target is a new family.
 */
export const planMechanismImport = (
  target: Family | null,
  imported: Family,
  mode: ImportConflictMode,
  addedSpecies: string[] = [],
): ImportPlan => {
  const mechanism = importedMechanism(imported);
  const matches = matchItems(target, imported);
  const mechanismName = uniqueMechanismName(target, mechanism.name);
  const existingResult: ImportItemResult =
    mode === "replace" ? "replaced" : "existing";
  const added = new Set(addedSpecies);
  const familyName = target?.name ?? "the family";

  const rows: ImportPreviewRow[] = [
    {
      kind: "Mechanism",
      name: mechanismName,
      result: "new",
      note:
        mechanismName !== mechanism.name
          ? `The family already has a mechanism named "${mechanism.name}".`
          : undefined,
    },
  ];
  const counts: ImportPlan["counts"] = {
    species: { new: 0, existing: 0 },
    reactions: { new: 0, existing: 0 },
    phases: { new: 0, existing: 0 },
  };
  const names = nameMap(imported);

  for (const s of imported.species) {
    const existing = matches.species.has(s.id);
    counts.species[existing ? "existing" : "new"]++;
    rows.push({
      kind: "Species",
      name: s.name,
      result: existing ? existingResult : "new",
      note: existing
        ? `Already in ${familyName}`
        : added.has(s.name)
          ? "The file uses this species but does not define it."
          : undefined,
    });
  }
  for (const r of imported.reactions) {
    const existing = matches.reactions.has(r.id);
    counts.reactions[existing ? "existing" : "new"]++;
    const equation = `${r.reactants.map((c) => names.get(c.speciesId)).join(" + ")} → ${r.products.map((c) => names.get(c.speciesId)).join(" + ")}`;
    rows.push({
      kind: "Reaction",
      name: r.name || equation,
      result: existing ? existingResult : "new",
      note: existing ? `Already in ${familyName}` : undefined,
    });
  }
  for (const p of imported.phases) {
    const existing = matches.phases.has(p.id);
    counts.phases[existing ? "existing" : "new"]++;
    rows.push({
      kind: "Phase",
      name: p.name,
      // A phase is never replaced. The phase of the family gets the new species.
      result: existing ? "existing" : "new",
      note: existing ? "Gets the species of the mechanism" : undefined,
    });
  }
  return { mechanismName, rows, counts };
};

/**
 * Adds the imported mechanism to the target family. A species, a reaction or
 * a phase that the family already has is used, or replaced if the mode is
 * "replace". The function does not change the target.
 */
export const mergeMechanismIntoFamily = (
  target: Family,
  imported: Family,
  mode: ImportConflictMode,
): { family: Family; mechanismId: UUID } => {
  const mechanism = importedMechanism(imported);
  const matches = matchItems(target, imported);
  const replace = mode === "replace";

  // The IDs of the target family for each imported ID.
  const ids = new Map<string, UUID>();
  const id = (importedId: string) => ids.get(importedId) as UUID;

  const species = [...target.species];
  for (const s of imported.species) {
    const match = matches.species.get(s.id);
    if (match) {
      ids.set(s.id, match.id);
      if (replace) {
        // The family keeps the fields that the file does not have.
        species[species.indexOf(match)] = {
          ...match,
          ...fieldsFromFile(s),
          id: match.id,
        };
      }
    } else {
      const newId = generateID();
      ids.set(s.id, newId);
      species.push({ ...s, id: newId });
    }
  }

  const phases = [...target.phases];
  for (const p of imported.phases) {
    const match = matches.phases.get(p.id);
    const speciesIds = unique(p.speciesIds.map(id));
    const remap = (values?: Record<UUID, number>) =>
      values
        ? (Object.fromEntries(
            Object.entries(values).map(([k, v]) => [id(k), v]),
          ) as Record<UUID, number>)
        : undefined;
    if (match) {
      ids.set(p.id, match.id);
      // The new values come first, so the values of the family stay unless
      // the mode is "replace".
      const merge = (
        current?: Record<UUID, number>,
        incoming?: Record<UUID, number>,
      ) =>
        current || incoming
          ? replace
            ? { ...current, ...incoming }
            : { ...incoming, ...current }
          : undefined;
      phases[phases.indexOf(match)] = {
        ...match,
        speciesIds: [...new Set([...match.speciesIds, ...speciesIds])],
        diffusionCoefficients: merge(
          match.diffusionCoefficients,
          remap(p.diffusionCoefficients),
        ),
        densities: merge(match.densities, remap(p.densities)),
      };
    } else {
      const newId = generateID();
      ids.set(p.id, newId);
      phases.push({
        ...p,
        id: newId,
        speciesIds,
        diffusionCoefficients: remap(p.diffusionCoefficients),
        densities: remap(p.densities),
      });
    }
  }

  const reactions = [...target.reactions];
  for (const r of imported.reactions) {
    const match = matches.reactions.get(r.id);
    const remapped: Reaction = {
      ...r,
      gasPhaseId: r.gasPhaseId ? id(r.gasPhaseId) : undefined,
      gasPhaseSpeciesId: r.gasPhaseSpeciesId
        ? id(r.gasPhaseSpeciesId)
        : undefined,
      reactants: r.reactants.map((c) => ({ ...c, speciesId: id(c.speciesId) })),
      products: r.products.map((c) => ({ ...c, speciesId: id(c.speciesId) })),
    };
    if (match) {
      ids.set(r.id, match.id);
      if (replace) {
        // The family keeps the fields that the file does not have, such as
        // the description and the reaction group.
        reactions[reactions.indexOf(match)] = {
          ...match,
          ...fieldsFromFile(remapped),
          id: match.id,
        };
      }
    } else {
      const newId = generateID();
      ids.set(r.id, newId);
      reactions.push({ ...remapped, id: newId });
    }
  }

  const newMechanism: Mechanism = {
    ...mechanism,
    id: generateID(),
    name: uniqueMechanismName(target, mechanism.name),
    familyId: target.id,
    speciesIds: unique(mechanism.speciesIds.map(id)),
    reactionIds: unique(mechanism.reactionIds.map(id)),
    phaseIds: unique(mechanism.phaseIds.map(id)),
  };

  return {
    family: {
      ...target,
      species,
      phases,
      reactions,
      mechanisms: [newMechanism, ...target.mechanisms],
    },
    mechanismId: newMechanism.id,
  };
};

/** Makes a new family that has only the imported mechanism. */
export const familyFromImportedMechanism = (
  imported: Family,
  name: string,
): Family => {
  const mechanism = importedMechanism(imported);
  return {
    ...imported,
    name: name.trim() || mechanism.name,
    description: `Made from the mechanism "${mechanism.name}" of an imported file`,
  };
};
