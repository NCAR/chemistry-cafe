import { UUID } from "crypto";
import { Family, Mechanism, Reaction } from "../types/chemistryModels";

// A mechanism is mostly a list of reactions. Its species and phases follow
// from its reactions: a reaction brings the species that it uses and its
// phase. A mechanism can also have extra species that no reaction uses, for
// example a tracer.

/** The species that a reaction uses. */
export const speciesOfReaction = (reaction: Reaction): Array<UUID> => [
  ...reaction.reactants.map((r) => r.speciesId),
  ...reaction.products.map((p) => p.speciesId),
  ...(reaction.gasPhaseSpeciesId ? [reaction.gasPhaseSpeciesId] : []),
];

const unique = <T>(values: Array<T>) => [...new Set(values)];

/**
 * Adds reactions to a mechanism, with the species that they use and their
 * phases.
 */
export const addReactionsToMechanism = (
  mechanism: Mechanism,
  family: Family,
  reactionIds: Array<UUID>,
): Mechanism => {
  const ids = new Set<string>(reactionIds);
  const added = family.reactions.filter((r) => ids.has(r.id));
  return {
    ...mechanism,
    reactionIds: unique([...reactionIds, ...mechanism.reactionIds]),
    speciesIds: unique([
      ...mechanism.speciesIds,
      ...added.flatMap(speciesOfReaction),
    ]),
    phaseIds: unique([
      ...mechanism.phaseIds,
      ...added.flatMap((r) => (r.gasPhaseId ? [r.gasPhaseId] : [])),
    ]),
  };
};

/**
 * Gives the species that leave a mechanism with its reactions: the species
 * of the reactions that no other reaction of the mechanism uses. A species
 * that no reaction uses (an extra species) stays.
 */
export const speciesLeavingWith = (
  mechanism: Mechanism,
  family: Family,
  reactionIds: Array<UUID>,
): Array<UUID> => {
  const removing = new Set<string>(reactionIds);
  const inMechanism = new Set<string>(mechanism.reactionIds);
  const used = new Set<string>();
  const usedByRemoved = new Set<UUID>();
  for (const reaction of family.reactions) {
    if (!inMechanism.has(reaction.id)) continue;
    const target = removing.has(reaction.id) ? usedByRemoved : used;
    for (const id of speciesOfReaction(reaction)) target.add(id);
  }
  return mechanism.speciesIds.filter(
    (id) => usedByRemoved.has(id) && !used.has(id),
  );
};

/**
 * Removes reactions from a mechanism, with the species that no other
 * reaction of the mechanism uses. The phases stay.
 */
export const removeReactionsFromMechanism = (
  mechanism: Mechanism,
  family: Family,
  reactionIds: Array<UUID>,
): Mechanism => {
  const leaving = new Set<string>(
    speciesLeavingWith(mechanism, family, reactionIds),
  );
  const removing = new Set<string>(reactionIds);
  return {
    ...mechanism,
    reactionIds: mechanism.reactionIds.filter((id) => !removing.has(id)),
    speciesIds: mechanism.speciesIds.filter((id) => !leaving.has(id)),
  };
};

/**
 * Gives the mechanisms that the user can change. A frozen copy of a verified
 * version is not one of them.
 */
export const editableMechanisms = (family: Family): Array<Mechanism> => {
  const frozenIds = new Set<string>(
    (family.verifiedVersions ?? []).map((v) => v.mechanismId),
  );
  return family.mechanisms.filter((m) => !frozenIds.has(m.id));
};

/**
 * Puts a reaction in exactly the given mechanisms of the family. A mechanism
 * that gets the reaction also gets its species and phase. A mechanism that
 * loses it also loses the species that no other reaction uses. Frozen copies
 * do not change.
 */
export const setReactionMechanisms = (
  family: Family,
  reactionId: UUID,
  mechanismIds: Array<UUID>,
): Family => {
  const wanted = new Set<string>(mechanismIds);
  const editable = new Set<string>(editableMechanisms(family).map((m) => m.id));
  return {
    ...family,
    mechanisms: family.mechanisms.map((m) => {
      if (!editable.has(m.id)) return m;
      const has = m.reactionIds.includes(reactionId);
      if (wanted.has(m.id) && !has) {
        return addReactionsToMechanism(m, family, [reactionId]);
      }
      if (!wanted.has(m.id) && has) {
        return removeReactionsFromMechanism(m, family, [reactionId]);
      }
      return m;
    }),
  };
};
