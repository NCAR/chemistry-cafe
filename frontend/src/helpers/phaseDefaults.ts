import { UUID } from "crypto";
import { Family, Phase, Species } from "../types/chemistryModels";
import { generateID } from "./localFamilies";

// Most species and reactions are in the gas phase. Other phases matter only
// for aerosol chemistry. So the editor puts new species and new reactions in
// the gas phase, and the user does not have to select it.

/**
 * Gives the phase that new species and reactions go into: the only phase of
 * the family, or else the phase named "gas".
 */
export const defaultPhaseOf = (
  family: Pick<Family, "phases">,
): Phase | undefined =>
  family.phases.length === 1
    ? family.phases[0]
    : family.phases.find((p) => p.name.trim().toLowerCase() === "gas");

/** Adds species to the default phase of the family, if it has one. */
export const addToDefaultPhase = (
  family: Family,
  speciesIds: Array<UUID>,
): Family => {
  const phase = defaultPhaseOf(family);
  if (!phase || speciesIds.length === 0) return family;
  const missing = speciesIds.filter((id) => !phase.speciesIds.includes(id));
  if (missing.length === 0) return family;
  return {
    ...family,
    phases: family.phases.map((p) =>
      p.id === phase.id
        ? { ...p, speciesIds: [...p.speciesIds, ...missing] }
        : p,
    ),
  };
};

/** A species name in an equation that the family does not have. */
export type UnknownSpecies = {
  name: string;
  /** A species of the family with the same letters in another case. */
  suggestion?: string;
};

const unknownPattern = /^Unknown species: (.*?)(?: \(did you mean (.*)\?\))?$/;

/** Gives the unknown species names in the errors of the equation parser. */
export const unknownSpeciesOf = (
  errors: Array<string>,
): Array<UnknownSpecies> => {
  const found = new Map<string, UnknownSpecies>();
  for (const error of errors) {
    const match = unknownPattern.exec(error);
    if (match && !found.has(match[1])) {
      found.set(match[1], { name: match[1], suggestion: match[2] });
    }
  }
  return [...found.values()];
};

/**
 * Makes a species for a name that an equation uses. "M" is the usual name of
 * the third body, so a species named "M" is a third body.
 */
export const newSpeciesNamed = (name: string): Species => ({
  id: generateID(),
  name,
  description: "",
  ...(name === "M" ? { isThirdBody: true } : {}),
});

/**
 * Changes a species name in an equation. Only a whole term changes, and its
 * coefficient stays, so "2 no2 + NO" becomes "2 NO2 + NO".
 */
export const replaceSpeciesName = (
  equation: string,
  from: string,
  to: string,
): string =>
  equation
    .split(/(\s*(?:\+|->|=>|→|=|\|)\s*)/)
    .map((part) => {
      // A name can start with a digit, for example "1-butene".
      if (part.trim() === from) return part.replace(from, to);
      const term = /^(\s*(?:\d+(?:\.\d+)?|\.\d+)?\s*\*?\s*)(.*?)(\s*)$/.exec(
        part,
      );
      return term && term[2] === from ? `${term[1]}${to}${term[3]}` : part;
    })
    .join("");
