import { Reaction, Species } from "../types/chemistryModels";

/**
 * Converts a reaction type key to a human-readable string
 * @param reactionType Reaction type key
 * @returns String value. Defaults to the given string by default
 */
export const reactionTypeToString = (reactionType: string): string => {
  switch (reactionType) {
    case "ARRHENIUS":
      return "Arrhenius";
    case "BRANCHED_NO_RO2":
      return "Branched NO RO2";
    case "EMISSION":
      return "Emission";
    case "FIRST_ORDER_LOSS":
      return "First-Order Loss";
    case "PHOTOLYSIS":
      return "Photolysis";
    case "SURFACE":
      return "Surface Reaction (Heterogenous)";
    case "TAYLOR_SERIES":
      return "Taylor Series";
    case "TERNARY_CHEMICAL_ACTIVATION":
      return "Ternary Chemical Activation";
    case "TERNARY_CHEMICAL_ACTIVATION_JPL19":
      return "Ternary Chemical Activation (JPL-19)";
    case "TROE":
      return "Troe (Fall-Off)";
    case "TUNNELING":
      return "Tunneling";
    case "USER_DEFINED":
      return "User-Defined";
    default:
      return reactionType;
  }
};

// A map from ID to species for each species list. A large family has many
// species, and a search of the list for each reactant and product is slow.
// Some code adds species to a list in place, so the map is made again when
// the length changes, and an ID that is not in the map uses a search.
const speciesMaps = new WeakMap<
  Array<Species>,
  { length: number; byId: Map<string, Species> }
>();

/** Finds the species with the given ID in a species list. */
export const findSpecies = (
  speciesList: Array<Species>,
  id: string,
): Species | undefined => {
  let cached = speciesMaps.get(speciesList);
  if (!cached || cached.length !== speciesList.length) {
    cached = {
      length: speciesList.length,
      byId: new Map(speciesList.map((species) => [species.id, species])),
    };
    speciesMaps.set(speciesList, cached);
  }
  return cached.byId.get(id) ?? speciesList.find((e) => e.id == id);
};

/**
 * Stringifies a reaction with a given species list.
 * @param reaction
 * @param speciesList
 * @returns
 */
export const reactionToString = (
  reaction: Reaction | undefined | null,
  speciesList: Array<Species>,
): string => {
  if (!reaction) {
    return "<none> -> <none>";
  }

  const reactants =
    reaction.reactants.length > 0
      ? reaction.reactants
      : reaction.gasPhaseSpeciesId
        ? [{ speciesId: reaction.gasPhaseSpeciesId, coefficient: 1 }]
        : [];

  const reactantStrings = [];
  for (const reactant of reactants) {
    const species = findSpecies(speciesList, reactant.speciesId);
    if (!species) {
      continue;
    }
    reactantStrings.push(
      `${reactant.coefficient != 1 ? reactant.coefficient : ""}${species.name}`,
    );
  }

  const productStrings = [];
  for (const product of reaction.products) {
    const species = findSpecies(speciesList, product.speciesId);
    if (!species) {
      continue;
    }
    productStrings.push(
      `${product.coefficient != 1 ? product.coefficient : ""}${species.name}`,
    );
  }

  return `${reactantStrings.join(" + ") || "<none>"} -> ${productStrings.join(" + ") || "<none>"}`;
};
