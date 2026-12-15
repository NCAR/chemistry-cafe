import { UUID } from "crypto";
import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  Species,
} from "../types/chemistryModels";
import { cloneFamily, generateID } from "./localFamilies";

// "Start from this version" copies the mechanism of a verified version, so
// that a user can change it. The copy goes into the same family as a new
// mechanism, or into a new draft family. The frozen copy of a version keeps a
// link to each live item (sourceObjectId), and the copy uses these links to
// find the items that the family already has.

/** Where "Start from this version" puts the copy. */
export type StartFromTarget = "family" | "new";

/** The number of items that the copy added to the family. */
export type StartFromCounts = {
  species: number;
  phases: number;
  reactions: number;
};

type Linked = { id: UUID; sourceObjectId?: UUID | null };

/**
 * Gives the items of the family that come from the same live item as the
 * frozen item: the live item itself, or an earlier copy of it.
 */
const linkedItems = <T extends Linked>(items: T[], frozen: Linked): T[] => {
  const source = frozen.sourceObjectId;
  if (!source) return [];
  return items.filter((i) => i.id === source || i.sourceObjectId === source);
};

/** JSON with sorted keys, so that two equal objects give the same text. */
const stableJson = (value: unknown): string =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
        )
      : v,
  );

/** The values of a reaction that the chemistry uses, without its IDs and dates. */
const reactionValues = (r: Reaction) => {
  const side = (components: Reaction["reactants"]) =>
    components
      .map((c) => stableJson(c))
      .sort()
      .join(";");
  return stableJson({
    name: r.name ?? "",
    description: r.description ?? "",
    type: r.type,
    gasPhaseId: r.gasPhaseId ?? null,
    gasPhaseSpeciesId: r.gasPhaseSpeciesId ?? null,
    reactants: side(r.reactants),
    products: side(r.products),
    attributes: Object.fromEntries(
      Object.entries(r.attributes ?? {}).map(([k, a]) => [k, a.value]),
    ),
    otherProperties: r.otherProperties ?? {},
  });
};

/** Gives a name that no mechanism of the family has. */
const uniqueMechanismName = (family: Family, name: string) => {
  const used = new Set(family.mechanisms.map((m) => m.name));
  if (!used.has(name)) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} (${n})`;
    if (!used.has(candidate)) return candidate;
  }
};

/** A mechanism with no verified status and no link to a verified mechanism. */
const unverified = (mechanism: Mechanism): Mechanism => ({
  ...mechanism,
  sourceObjectId: null,
  verified: false,
  verifiedDate: null,
  verifiedBy: null,
});

/**
 * Gives a family with only one mechanism, and only the species, phases,
 * reactions and groups that the mechanism uses.
 */
export const mechanismSubset = (family: Family, mechanismId: UUID): Family => {
  const mechanism = family.mechanisms.find((m) => m.id === mechanismId);
  if (!mechanism) {
    throw new Error("The verified version does not have this mechanism.");
  }
  const reactionIds = new Set<string>(mechanism.reactionIds);
  const reactions = family.reactions.filter((r) => reactionIds.has(r.id));

  const speciesIds = new Set<string>(mechanism.speciesIds);
  const phaseIds = new Set<string>(mechanism.phaseIds);
  for (const r of reactions) {
    for (const c of [...r.reactants, ...r.products])
      speciesIds.add(c.speciesId);
    if (r.gasPhaseSpeciesId) speciesIds.add(r.gasPhaseSpeciesId);
    if (r.gasPhaseId) phaseIds.add(r.gasPhaseId);
  }
  const reactionGroupIds = new Set<string>(
    reactions.flatMap((r) => (r.reactionGroupId ? [r.reactionGroupId] : [])),
  );
  const inSubset = (id: string) => speciesIds.has(id);

  return {
    ...family,
    species: family.species.filter((s) => inSubset(s.id)),
    phases: family.phases
      .filter((p) => phaseIds.has(p.id))
      .map((p) => ({ ...p, speciesIds: p.speciesIds.filter(inSubset) })),
    reactions,
    speciesGroups: (family.speciesGroups ?? [])
      .filter((g) => g.speciesIds.some(inSubset))
      .map((g) => ({ ...g, speciesIds: g.speciesIds.filter(inSubset) })),
    reactionGroups: (family.reactionGroups ?? []).filter((g) =>
      reactionGroupIds.has(g.id),
    ),
    mechanisms: [mechanism],
    verifiedVersions: [],
  };
};

/**
 * Makes a new draft family from one mechanism. The draft has only this
 * mechanism and the items that it uses, with new IDs.
 * @param family The family of the mechanism, or the frozen family version of
 * a verified version.
 * @param name The name of the mechanism or the verified version.
 */
export const mechanismDraft = (
  family: Family,
  mechanismId: UUID,
  name: string,
): Family => {
  const draft = cloneFamily(mechanismSubset(family, mechanismId));
  draft.name = `${name} (Draft)`;
  draft.mechanisms = draft.mechanisms.map(unverified);
  return draft;
};

/**
 * Adds the mechanism of a verified version to its family, as a new mechanism
 * that the user can change. The function does not change the target.
 *
 * - A species or a phase uses the item of the family that it is linked to, or
 *   else the item with the same name. A phase gets the species that it needs.
 * - A reaction uses a linked reaction of the family only when the values are
 *   the same. Otherwise the copy adds the reaction of the version, so the new
 *   mechanism has the verified chemistry.
 * - An item that the family does not have is added.
 * @param target The live family.
 * @param frozen The frozen family version of the verified version.
 */
export const addVersionToFamily = (
  target: Family,
  frozen: Family,
  frozenMechanismId: UUID,
  versionName: string,
): { family: Family; mechanismId: UUID; added: StartFromCounts } => {
  const subset = mechanismSubset(frozen, frozenMechanismId);
  const mechanism = subset.mechanisms[0];
  const added: StartFromCounts = { species: 0, phases: 0, reactions: 0 };

  // The ID in the target family for each frozen ID.
  const ids = new Map<string, UUID>();
  const id = (frozenId: string) => ids.get(frozenId) as UUID;
  // An added item links to the same live item as the frozen item, so that a
  // later copy can find it.
  const sourceOf = (item: Linked) => item.sourceObjectId ?? item.id;

  const species: Species[] = [...target.species];
  for (const s of subset.species) {
    const match =
      linkedItems(species, s)[0] ?? species.find((x) => x.name === s.name);
    if (match) {
      ids.set(s.id, match.id);
    } else {
      const newId = generateID();
      ids.set(s.id, newId);
      species.push({ ...s, id: newId, sourceObjectId: sourceOf(s) });
      added.species++;
    }
  }

  const remap = (values?: Record<UUID, number>) =>
    values
      ? (Object.fromEntries(
          Object.entries(values).map(([k, v]) => [id(k), v]),
        ) as Record<UUID, number>)
      : undefined;
  const phases: Phase[] = [...target.phases];
  for (const p of subset.phases) {
    const speciesIds = p.speciesIds.map(id);
    const match =
      linkedItems(phases, p)[0] ?? phases.find((x) => x.name === p.name);
    if (match) {
      ids.set(p.id, match.id);
      const missing = speciesIds.filter((s) => !match.speciesIds.includes(s));
      if (missing.length > 0) {
        // The phase keeps its values, and gets the values of the new species.
        phases[phases.indexOf(match)] = {
          ...match,
          speciesIds: [...match.speciesIds, ...missing],
          diffusionCoefficients: {
            ...remap(p.diffusionCoefficients),
            ...match.diffusionCoefficients,
          },
          densities: { ...remap(p.densities), ...match.densities },
        };
      }
    } else {
      const newId = generateID();
      ids.set(p.id, newId);
      phases.push({
        ...p,
        id: newId,
        speciesIds,
        diffusionCoefficients: remap(p.diffusionCoefficients),
        densities: remap(p.densities),
        sourceObjectId: sourceOf(p),
      });
      added.phases++;
    }
  }

  // A reaction group of the version, as a group of the family.
  const targetGroups = target.reactionGroups ?? [];
  const groupId = (frozenGroupId?: UUID) => {
    const group = subset.reactionGroups?.find((g) => g.id === frozenGroupId);
    if (!group) return undefined;
    return (
      linkedItems(targetGroups, group)[0] ??
      targetGroups.find((g) => g.name === group.name)
    )?.id;
  };

  const reactions: Reaction[] = [...target.reactions];
  for (const r of subset.reactions) {
    const remapped: Reaction = {
      ...r,
      gasPhaseId: r.gasPhaseId ? id(r.gasPhaseId) : undefined,
      gasPhaseSpeciesId: r.gasPhaseSpeciesId
        ? id(r.gasPhaseSpeciesId)
        : undefined,
      reactants: r.reactants.map((c) => ({ ...c, speciesId: id(c.speciesId) })),
      products: r.products.map((c) => ({ ...c, speciesId: id(c.speciesId) })),
      reactionGroupId: groupId(r.reactionGroupId),
    };
    const values = reactionValues(remapped);
    const match = linkedItems(reactions, r).find(
      (c) => reactionValues(c) === values,
    );
    if (match) {
      ids.set(r.id, match.id);
    } else {
      const newId = generateID();
      ids.set(r.id, newId);
      reactions.push({ ...remapped, id: newId, sourceObjectId: sourceOf(r) });
      added.reactions++;
    }
  }

  const newMechanism: Mechanism = unverified({
    ...mechanism,
    id: generateID(),
    familyId: target.id,
    name: uniqueMechanismName(target, `${versionName} (copy)`),
    speciesIds: [...new Set(mechanism.speciesIds.map(id))],
    phaseIds: [...new Set(mechanism.phaseIds.map(id))],
    reactionIds: [...new Set(mechanism.reactionIds.map(id))],
  });

  return {
    family: {
      ...target,
      species,
      phases,
      reactions,
      mechanisms: [newMechanism, ...target.mechanisms],
    },
    mechanismId: newMechanism.id,
    added,
  };
};

/**
 * Adds a copy of a mechanism of the family. The copy uses the same species,
 * phases and reactions, and has no verified status.
 */
export const duplicateMechanism = (
  family: Family,
  mechanismId: UUID,
): { family: Family; mechanismId: UUID } => {
  const mechanism = family.mechanisms.find((m) => m.id === mechanismId);
  if (!mechanism) throw new Error("The family does not have this mechanism.");
  const copy = unverified({
    ...structuredClone(mechanism),
    id: generateID(),
    name: uniqueMechanismName(family, `${mechanism.name} (copy)`),
  });
  return {
    family: { ...family, mechanisms: [copy, ...family.mechanisms] },
    mechanismId: copy.id,
  };
};

/** Gives the message that tells the user what the copy added. */
export const startFromMessage = (name: string, added: StartFromCounts) => {
  const parts = (
    [
      [added.species, "species", "species"],
      [added.phases, "phase", "phases"],
      [added.reactions, "reaction", "reactions"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return parts.length === 0
    ? `Added the mechanism "${name}". It uses only items that the family already has.`
    : `Added the mechanism "${name}". The family did not have ${parts.join(", ")} of the verified version, so they are added.`;
};

/** A copy that the snapshot page keeps for the editor of the live family. */
export type PendingStartFrom = {
  familyId: string;
  frozen: Family;
  frozenMechanismId: UUID;
  versionName: string;
};

let pending: PendingStartFrom | null = null;

/**
 * Keeps a copy for the editor of the live family. The snapshot page shows the
 * frozen family, so it opens the live family first. The copy stays in memory,
 * so a page reload clears it.
 */
export const savePendingStartFrom = (value: PendingStartFrom) => {
  pending = value;
};

/**
 * Gives the copy for the family, or null. The copy is removed, also when it is
 * for another family, so an old copy cannot go into a family later. While the
 * editor still shows the frozen family, the copy stays and the function gives
 * null, because the live family has not loaded yet.
 */
export const takePendingStartFrom = (
  family: Family,
): PendingStartFrom | null => {
  if (pending && family === pending.frozen) return null;
  const value = pending;
  pending = null;
  return value?.familyId === family.id ? value : null;
};
