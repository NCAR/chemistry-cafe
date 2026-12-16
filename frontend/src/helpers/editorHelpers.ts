import { UUID } from "crypto";
import { Family, Species } from "../types/chemistryModels";
import { generateID } from "./localFamilies";
import { addToDefaultPhase } from "./phaseDefaults";

export const applySpeciesRowUpdate = (
  family: Family,
  ...updatedSpecies: Species[]
): Family => {
  const speciesList = [...family.species];
  const idxMap = new Map<UUID, number>(speciesList.map((s, i) => [s.id, i]));
  const temp = [];
  for (const upSpec of updatedSpecies) {
    const idx = idxMap.get(upSpec.id);
    if (idx !== undefined) {
      speciesList[idx] = {
        ...speciesList[idx],
        ...upSpec,
      };
    } else {
      idxMap.set(upSpec.id, speciesList.length);
      temp.push({
        ...upSpec,
      });
    }
  }
  speciesList.unshift(...temp);

  // A new species goes into the gas phase.
  return addToDefaultPhase(
    { ...family, species: speciesList },
    temp.map((s) => s.id),
  );
};

/** Splits a pasted list of species names. Spaces, commas, and line breaks separate the names. */
export const splitSpeciesNames = (text: string): string[] =>
  text.split(/[\s,]+/).filter((name) => name !== "");

/**
 * Adds a species for each new name in a pasted list, for example "O3 NO NO2 OH".
 * It skips a name that is already in the family. A name that is repeated in
 * the list counts only one time.
 * @returns The new family, the added names, and the skipped names (the names
 *   that are already in the family).
 */
export const addSpeciesByName = (
  family: Family,
  text: string,
): { family: Family; added: string[]; skipped: string[] } => {
  const inFamily = new Set(family.species.map((s) => s.name));
  // A name that is repeated in the list counts only one time.
  const names = [...new Set(splitSpeciesNames(text))];
  const added = names.filter((name) => !inFamily.has(name));
  const skipped = names.filter((name) => inFamily.has(name));
  const newSpecies: Species[] = added.map((name) => ({
    id: generateID(),
    name,
    description: "",
  }));
  return {
    family: applySpeciesRowUpdate(family, ...newSpecies),
    added,
    skipped,
  };
};

const isOptionSet = (value: unknown): boolean => {
  return (
    value != null && value != "" && !(typeof value === "number" && isNaN(value))
  );
};

export const speciesExclusiveConflict = (species: Species): boolean => {
  return (
    (isOptionSet(species.constantConcentration) ? 1 : 0) +
      (isOptionSet(species.constantMixingRatio) ? 1 : 0) +
      (species.isThirdBody ? 1 : 0) >
    1
  );
};

/** Deletes reactions from a family and from each mechanism that has them. */
export function removeReactions(
  family: Family,
  reactionIds: Array<UUID>,
): Family {
  const ids = new Set<string>(reactionIds);
  return {
    ...family,
    reactions: family.reactions.filter((reaction) => !ids.has(reaction.id)),
    mechanisms: family.mechanisms.map((mechanism) => ({
      ...mechanism,
      reactionIds: mechanism.reactionIds.filter((id) => !ids.has(id)),
    })),
    isModified: true,
  };
}
