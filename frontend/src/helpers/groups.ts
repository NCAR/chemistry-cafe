import { UUID } from "crypto";
import { Family, ReactionGroup, SpeciesGroup } from "../types/chemistryModels";

/**
 * An empty list of groups for a family that has none. A table gets the same
 * array on each render, so its memoized columns do not change.
 */
export const NO_GROUPS: Array<never> = [];

/**
 * Sorts groups by their sort order, and then by name. A group without a sort
 * order comes after the groups that have one.
 */
export function sortGroups<T extends SpeciesGroup | ReactionGroup>(
  groups: Array<T>,
): Array<T> {
  return [...groups].sort((a, b) => {
    const orderA = a.sortOrder ?? Number.POSITIVE_INFINITY;
    const orderB = b.sortOrder ?? Number.POSITIVE_INFINITY;
    if (orderA !== orderB) {
      return orderA < orderB ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Gives true when another group in the list has this name. The comparison
 * uses the case, so "NOX" and "NOx" are two different names.
 */
export function isGroupNameTaken(
  groups: Array<SpeciesGroup | ReactionGroup>,
  name: string,
  ownId?: UUID,
): boolean {
  const trimmed = name.trim();
  return groups.some((group) => group.id !== ownId && group.name === trimmed);
}

/** Gives the species groups that contain the species, in their sort order. */
export function groupsOfSpecies(
  family: Family,
  speciesId: UUID,
): Array<SpeciesGroup> {
  return sortGroups(family.speciesGroups ?? []).filter((group) =>
    group.speciesIds.includes(speciesId),
  );
}

/** Adds the species to a species group. A species already in it stays once. */
export function addSpeciesToGroup(
  family: Family,
  groupId: UUID,
  speciesIds: Array<UUID>,
): Family {
  return {
    ...family,
    speciesGroups: (family.speciesGroups ?? []).map((group) =>
      group.id === groupId
        ? {
            ...group,
            speciesIds: [...new Set([...group.speciesIds, ...speciesIds])],
          }
        : group,
    ),
  };
}

/** Removes the species from a species group. */
export function removeSpeciesFromGroup(
  family: Family,
  groupId: UUID,
  speciesIds: Array<UUID>,
): Family {
  const ids = new Set(speciesIds);
  return {
    ...family,
    speciesGroups: (family.speciesGroups ?? []).map((group) =>
      group.id === groupId
        ? {
            ...group,
            speciesIds: group.speciesIds.filter((id) => !ids.has(id)),
          }
        : group,
    ),
  };
}

/**
 * Sets the species groups of one species. The species leaves the groups that
 * are not in the list, and goes into the groups that are.
 */
export function setGroupsOfSpecies(
  family: Family,
  speciesId: UUID,
  groupIds: Array<UUID>,
): Family {
  const ids = new Set(groupIds);
  return {
    ...family,
    speciesGroups: (family.speciesGroups ?? []).map((group) => {
      const isMember = group.speciesIds.includes(speciesId);
      if (ids.has(group.id) && !isMember) {
        return { ...group, speciesIds: [...group.speciesIds, speciesId] };
      }
      if (!ids.has(group.id) && isMember) {
        return {
          ...group,
          speciesIds: group.speciesIds.filter((id) => id !== speciesId),
        };
      }
      return group;
    }),
  };
}

/** Removes deleted species from all the species groups. */
export function removeSpeciesFromAllGroups(
  family: Family,
  speciesIds: Array<UUID>,
): Family {
  if (!family.speciesGroups) {
    return family;
  }
  const ids = new Set<string>(speciesIds);
  return {
    ...family,
    speciesGroups: family.speciesGroups.map((group) => ({
      ...group,
      speciesIds: group.speciesIds.filter((id) => !ids.has(id)),
    })),
  };
}

/** Sets the reaction group of reactions. Undefined means no group. */
export function setReactionGroup(
  family: Family,
  reactionIds: Array<UUID>,
  groupId: UUID | undefined,
): Family {
  const ids = new Set(reactionIds);
  return {
    ...family,
    reactions: family.reactions.map((reaction) =>
      ids.has(reaction.id)
        ? { ...reaction, reactionGroupId: groupId }
        : reaction,
    ),
  };
}

/** Deletes species groups. The species stay in the family. */
export function deleteSpeciesGroups(
  family: Family,
  groupIds: Array<UUID>,
): Family {
  const ids = new Set<string>(groupIds);
  return {
    ...family,
    speciesGroups: (family.speciesGroups ?? []).filter(
      (group) => !ids.has(group.id),
    ),
  };
}

/** Deletes reaction groups. Their reactions stay, with no group. */
export function deleteReactionGroups(
  family: Family,
  groupIds: Array<UUID>,
): Family {
  const ids = new Set<string>(groupIds);
  return {
    ...family,
    reactionGroups: (family.reactionGroups ?? []).filter(
      (group) => !ids.has(group.id),
    ),
    reactions: family.reactions.map((reaction) =>
      reaction.reactionGroupId && ids.has(reaction.reactionGroupId)
        ? { ...reaction, reactionGroupId: undefined }
        : reaction,
    ),
  };
}
