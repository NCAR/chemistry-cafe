import { UUID } from "crypto";
import {
  APIFamily,
  APIMechanism,
  APIPhase,
  APIProduct,
  APIReactant,
  APIReaction,
  APIReactionGroup,
  APISpecies,
  APISpeciesGroup,
  APIUser,
} from "../API/API_Interfaces";
import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  reactionAttributeOptions,
  ReactionGroup,
  ReactionTypeName,
  Species,
  SpeciesGroup,
} from "../types/chemistryModels";
import { updateFamily } from "../API/API_UpdateMethods";
import { getFamily } from "../API/API_GetMethods";
import { createFamily } from "../API/API_CreateMethods";
import { removeFamilyLocally } from "./localFamilies";

/**
 * Converts a species as defined by the backend to a species as defined by the frontend.
 * This is intended to be called right after a backend request.
 *
 * APISpecies -> Species
 * @param apiSpecies Species information from  the backend
 */
export function apiToFrontendSpecies(apiSpecies: APISpecies): Species {
  const formattedSpecies: Species = {
    absoluteTolerance: apiSpecies.absoluteTolerance ?? undefined,
    constantConcentration: apiSpecies.constantConcentration ?? undefined,
    constantMixingRatio: apiSpecies.constantMixingRatio ?? undefined,
    description: apiSpecies.description || "",
    id: apiSpecies.id,
    isThirdBody: apiSpecies.isThirdBody ?? undefined,
    molecularWeight: apiSpecies.molecularWeight ?? undefined,
    name: apiSpecies.name ?? "<Empty>",
    sourceObjectId: apiSpecies.sourceObjectId,
    otherProperties: apiSpecies.otherProperties ?? undefined,
  };
  return formattedSpecies;
}

/**
 * Converts a species as defined by the frontend to a species as defined by the backend.
 * This is intended to be called right before a backend request and assumes the family is already in the database.
 *
 * If the species is not currently in the database, its id will default to '00000000-0000-0000-0000-000000000000'
 * This will not reflect its returned id when creating the species
 *
 * Species -> APISpecies
 * @param species Species information to convert
 */
export function frontendToAPISpecies(species: Species): APISpecies {
  const formattedSpecies: APISpecies = {
    absoluteTolerance: species.absoluteTolerance,
    constantConcentration: species.constantConcentration,
    constantMixingRatio: species.constantMixingRatio,
    description: species.description,
    id: species.id,
    isThirdBody: species.isThirdBody,
    molecularWeight: species.molecularWeight,
    name: species.name,
    sourceObjectId: species.sourceObjectId,
    otherProperties: species.otherProperties,
  };
  return formattedSpecies;
}

/**
 * Converts a reaction as defined by the backend to a reaction as defined by the frontend.
 * This is intended to be called right after a backend request.
 *
 * APIReaction -> Reaction
 * @param apiReaction Reaction information from the backend
 */
export function apiToFrontendReaction(apiReaction: APIReaction): Reaction {
  const formattedReaction: Reaction = {
    id: apiReaction.id,
    name: apiReaction.name,
    description: apiReaction.description ?? "",
    type: apiReaction.reactionType as ReactionTypeName,
    reactants: apiReaction.reactants,
    products: apiReaction.products,
    gasPhaseId: apiReaction.gasPhaseId as UUID | undefined,
    gasPhaseSpeciesId: apiReaction.gasPhaseSpeciesId as UUID | undefined,
    reactionGroupId: apiReaction.reactionGroupId ?? undefined,
    sourceObjectId: apiReaction.sourceObjectId,
    otherProperties: apiReaction.otherProperties ?? undefined,
    attributes: {},
  };

  // Every reaction type has its own dedicated parameter table (#268).
  // Read the matching one back into reaction.attributes.
  if (apiReaction.reactionType === "ARRHENIUS" && apiReaction.arrhenius) {
    const arrheniusValues: Record<string, number | null | undefined> = {
      A: apiReaction.arrhenius.a,
      B: apiReaction.arrhenius.b,
      C: apiReaction.arrhenius.c,
      Ea: apiReaction.arrhenius.ea,
      D: apiReaction.arrhenius.d,
      E: apiReaction.arrhenius.e,
    };
    for (const [key, value] of Object.entries(arrheniusValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.ARRHENIUS?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "TUNNELING" && apiReaction.tunneling) {
    const tunnelingValues: Record<string, number | null | undefined> = {
      A: apiReaction.tunneling.a,
      B: apiReaction.tunneling.b,
      C: apiReaction.tunneling.c,
    };
    for (const [key, value] of Object.entries(tunnelingValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.TUNNELING?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "TROE" && apiReaction.troe) {
    const troeValues: Record<string, number | null | undefined> = {
      k0A: apiReaction.troe.k0A,
      k0B: apiReaction.troe.k0B,
      k0C: apiReaction.troe.k0C,
      kinfA: apiReaction.troe.kinfA,
      kinfB: apiReaction.troe.kinfB,
      kinfC: apiReaction.troe.kinfC,
      Fc: apiReaction.troe.fc,
      N: apiReaction.troe.n,
    };
    for (const [key, value] of Object.entries(troeValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.TROE?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (
    apiReaction.reactionType === "TERNARY_CHEMICAL_ACTIVATION" &&
    apiReaction.ternaryChemicalActivation
  ) {
    const tcaValues: Record<string, number | null | undefined> = {
      k0A: apiReaction.ternaryChemicalActivation.k0A,
      k0B: apiReaction.ternaryChemicalActivation.k0B,
      k0C: apiReaction.ternaryChemicalActivation.k0C,
      kinfA: apiReaction.ternaryChemicalActivation.kinfA,
      kinfB: apiReaction.ternaryChemicalActivation.kinfB,
      kinfC: apiReaction.ternaryChemicalActivation.kinfC,
      Fc: apiReaction.ternaryChemicalActivation.fc,
      N: apiReaction.ternaryChemicalActivation.n,
    };
    for (const [key, value] of Object.entries(tcaValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute =
        reactionAttributeOptions.TERNARY_CHEMICAL_ACTIVATION?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (
    apiReaction.reactionType === "TERNARY_CHEMICAL_ACTIVATION_JPL19" &&
    apiReaction.ternaryChemicalActivationJpl19
  ) {
    const jpl19 = apiReaction.ternaryChemicalActivationJpl19;
    const jpl19Values: Record<string, number | null | undefined> = {
      k0A: jpl19.k0A,
      k0B: jpl19.k0B,
      k0C: jpl19.k0C,
      k0D: jpl19.k0D,
      kinfA: jpl19.kinfA,
      kinfB: jpl19.kinfB,
      kinfC: jpl19.kinfC,
      kinfD: jpl19.kinfD,
      kintA: jpl19.kintA,
      kintB: jpl19.kintB,
      kintC: jpl19.kintC,
      kintD: jpl19.kintD,
      Fc: jpl19.fc,
      N: jpl19.n,
    };
    for (const [key, value] of Object.entries(jpl19Values)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute =
        reactionAttributeOptions.TERNARY_CHEMICAL_ACTIVATION_JPL19?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "BRANCHED_NO_RO2" && apiReaction.branched) {
    const branchedValues: Record<string, number | null | undefined> = {
      X: apiReaction.branched.x,
      Y: apiReaction.branched.y,
      a0: apiReaction.branched.a0,
      n: apiReaction.branched.n,
    };
    for (const [key, value] of Object.entries(branchedValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.BRANCHED_NO_RO2?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (
    apiReaction.reactionType === "TAYLOR_SERIES" &&
    apiReaction.taylorSeries
  ) {
    const taylorSeriesValues: Record<
      string,
      number | Array<number> | null | undefined
    > = {
      A: apiReaction.taylorSeries.a,
      B: apiReaction.taylorSeries.b,
      C: apiReaction.taylorSeries.c,
      Ea: apiReaction.taylorSeries.ea,
      D: apiReaction.taylorSeries.d,
      E: apiReaction.taylorSeries.e,
      taylorCoefficients: apiReaction.taylorSeries.taylorCoefficients,
    };
    for (const [key, value] of Object.entries(taylorSeriesValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.TAYLOR_SERIES?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "SURFACE" && apiReaction.surface) {
    const surfaceValues: Record<string, number | null | undefined> = {
      reactionProbability: apiReaction.surface.reactionProbability,
    };
    for (const [key, value] of Object.entries(surfaceValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.SURFACE?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "EMISSION" && apiReaction.emission) {
    const emissionValues: Record<string, number | null | undefined> = {
      scalingFactor: apiReaction.emission.scalingFactor,
    };
    for (const [key, value] of Object.entries(emissionValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.EMISSION?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (
    apiReaction.reactionType === "FIRST_ORDER_LOSS" &&
    apiReaction.firstOrderLoss
  ) {
    const firstOrderLossValues: Record<string, number | null | undefined> = {
      scalingFactor: apiReaction.firstOrderLoss.scalingFactor,
    };
    for (const [key, value] of Object.entries(firstOrderLossValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.FIRST_ORDER_LOSS?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "PHOTOLYSIS" && apiReaction.photolysis) {
    const photolysisValues: Record<string, number | null | undefined> = {
      scalingFactor: apiReaction.photolysis.scalingFactor,
    };
    for (const [key, value] of Object.entries(photolysisValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.PHOTOLYSIS?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  if (apiReaction.reactionType === "USER_DEFINED" && apiReaction.userDefined) {
    const userDefinedValues: Record<string, number | null | undefined> = {
      scalingFactor: apiReaction.userDefined.scalingFactor,
    };
    for (const [key, value] of Object.entries(userDefinedValues)) {
      if (value === null || value === undefined) {
        continue;
      }
      const defaultAttribute = reactionAttributeOptions.USER_DEFINED?.[key];
      formattedReaction.attributes[key] = {
        ...defaultAttribute,
        value,
      };
    }
  }

  return formattedReaction;
}

/**
 * Converts a reaction as defined by the frontend to a reaction as defined by the backend.
 * This is intended to be called right before a backend request.
 *
 * If the reaction is not currently in the database, its id will default to '00000000-0000-0000-0000-000000000000'
 * This will not reflect its returned id when creating the reaction
 *
 * Reaction -> APIReaction
 * @param reaction Reaction information to convert
 */
export function frontendToAPIReaction(reaction: Reaction): APIReaction {
  const formattedReaction: APIReaction = {
    id: reaction.id,
    name: reaction.name,
    description: reaction.description ?? "",
    reactants: reaction.reactants as Array<APIReactant>,
    products: reaction.products as Array<APIProduct>,
    gasPhaseId: reaction.gasPhaseId as UUID,
    gasPhaseSpeciesId: reaction.gasPhaseSpeciesId as UUID,
    reactionGroupId: reaction.reactionGroupId ?? null,
    sourceObjectId: reaction.sourceObjectId,
    otherProperties: reaction.otherProperties,
    reactionType: reaction.type,
  };

  // Every reaction type has its own dedicated parameter table (#268);
  // write to that table's field instead of reaction.attributes.
  const numOrNull = (value: number | number[] | string | undefined) =>
    typeof value === "number" ? value : null;

  if (reaction.type === "ARRHENIUS") {
    formattedReaction.arrhenius = {
      a: numOrNull(reaction.attributes["A"]?.value),
      b: numOrNull(reaction.attributes["B"]?.value),
      c: numOrNull(reaction.attributes["C"]?.value),
      ea: numOrNull(reaction.attributes["Ea"]?.value),
      d: numOrNull(reaction.attributes["D"]?.value),
      e: numOrNull(reaction.attributes["E"]?.value),
    };
  } else if (reaction.type === "TUNNELING") {
    formattedReaction.tunneling = {
      a: numOrNull(reaction.attributes["A"]?.value),
      b: numOrNull(reaction.attributes["B"]?.value),
      c: numOrNull(reaction.attributes["C"]?.value),
    };
  } else if (reaction.type === "TROE") {
    formattedReaction.troe = {
      k0A: numOrNull(reaction.attributes["k0A"]?.value),
      k0B: numOrNull(reaction.attributes["k0B"]?.value),
      k0C: numOrNull(reaction.attributes["k0C"]?.value),
      kinfA: numOrNull(reaction.attributes["kinfA"]?.value),
      kinfB: numOrNull(reaction.attributes["kinfB"]?.value),
      kinfC: numOrNull(reaction.attributes["kinfC"]?.value),
      fc: numOrNull(reaction.attributes["Fc"]?.value),
      n: numOrNull(reaction.attributes["N"]?.value),
    };
  } else if (reaction.type === "TERNARY_CHEMICAL_ACTIVATION") {
    formattedReaction.ternaryChemicalActivation = {
      k0A: numOrNull(reaction.attributes["k0A"]?.value),
      k0B: numOrNull(reaction.attributes["k0B"]?.value),
      k0C: numOrNull(reaction.attributes["k0C"]?.value),
      kinfA: numOrNull(reaction.attributes["kinfA"]?.value),
      kinfB: numOrNull(reaction.attributes["kinfB"]?.value),
      kinfC: numOrNull(reaction.attributes["kinfC"]?.value),
      fc: numOrNull(reaction.attributes["Fc"]?.value),
      n: numOrNull(reaction.attributes["N"]?.value),
    };
  } else if (reaction.type === "TERNARY_CHEMICAL_ACTIVATION_JPL19") {
    formattedReaction.ternaryChemicalActivationJpl19 = {
      k0A: numOrNull(reaction.attributes["k0A"]?.value),
      k0B: numOrNull(reaction.attributes["k0B"]?.value),
      k0C: numOrNull(reaction.attributes["k0C"]?.value),
      k0D: numOrNull(reaction.attributes["k0D"]?.value),
      kinfA: numOrNull(reaction.attributes["kinfA"]?.value),
      kinfB: numOrNull(reaction.attributes["kinfB"]?.value),
      kinfC: numOrNull(reaction.attributes["kinfC"]?.value),
      kinfD: numOrNull(reaction.attributes["kinfD"]?.value),
      kintA: numOrNull(reaction.attributes["kintA"]?.value),
      kintB: numOrNull(reaction.attributes["kintB"]?.value),
      kintC: numOrNull(reaction.attributes["kintC"]?.value),
      kintD: numOrNull(reaction.attributes["kintD"]?.value),
      fc: numOrNull(reaction.attributes["Fc"]?.value),
      n: numOrNull(reaction.attributes["N"]?.value),
    };
  } else if (reaction.type === "BRANCHED_NO_RO2") {
    formattedReaction.branched = {
      x: numOrNull(reaction.attributes["X"]?.value),
      y: numOrNull(reaction.attributes["Y"]?.value),
      a0: numOrNull(reaction.attributes["a0"]?.value),
      n: numOrNull(reaction.attributes["n"]?.value),
    };
  } else if (reaction.type === "TAYLOR_SERIES") {
    const taylorCoefficients = reaction.attributes["taylorCoefficients"]?.value;
    formattedReaction.taylorSeries = {
      a: numOrNull(reaction.attributes["A"]?.value),
      b: numOrNull(reaction.attributes["B"]?.value),
      c: numOrNull(reaction.attributes["C"]?.value),
      ea: numOrNull(reaction.attributes["Ea"]?.value),
      d: numOrNull(reaction.attributes["D"]?.value),
      e: numOrNull(reaction.attributes["E"]?.value),
      taylorCoefficients: Array.isArray(taylorCoefficients)
        ? taylorCoefficients
        : null,
    };
  } else if (reaction.type === "SURFACE") {
    formattedReaction.surface = {
      reactionProbability: numOrNull(
        reaction.attributes["reactionProbability"]?.value,
      ),
    };
  } else if (reaction.type === "EMISSION") {
    formattedReaction.emission = {
      scalingFactor: numOrNull(reaction.attributes["scalingFactor"]?.value),
    };
  } else if (reaction.type === "FIRST_ORDER_LOSS") {
    formattedReaction.firstOrderLoss = {
      scalingFactor: numOrNull(reaction.attributes["scalingFactor"]?.value),
    };
  } else if (reaction.type === "PHOTOLYSIS") {
    formattedReaction.photolysis = {
      scalingFactor: numOrNull(reaction.attributes["scalingFactor"]?.value),
    };
  } else if (reaction.type === "USER_DEFINED") {
    formattedReaction.userDefined = {
      scalingFactor: numOrNull(reaction.attributes["scalingFactor"]?.value),
    };
  }

  return formattedReaction;
}

/**
 * Converts a reaction as defined by the backend to a reaction as defined by the frontend.
 * This is intended to be called right after a backend request.
 *
 * @param phase Phase returned from the backend
 */
export function apiToFrontendPhase(phase: APIPhase): Phase {
  const formattedPhase: Phase = {
    id: phase.id,
    name: phase.name,
    description: phase.description ?? "",
    speciesIds: phase.speciesIds,
    diffusionCoefficients: phase.diffusionCoefficients ?? {},
    densities: phase.densities ?? {},
    otherProperties: phase.otherProperties ?? undefined,
    sourceObjectId: phase.sourceObjectId,
  };
  return formattedPhase;
}

/**
 * Converts a phase as defined by the frontend to a phase as defined by the backend.
 * This is intended to be called right before a backend request.
 *
 * If the phase is not currently in the database, its id will default to '00000000-0000-0000-0000-000000000000'
 * This will not reflect its returned id when creating the phase
 *
 * Nested objects will be converted to shells with only the id being valid.
 * This will not add any nested object ids that have invalid UUIDs
 *
 * Phase -> APIPhase
 * @param phase Phase information to convert
 */
export function frontendToAPIPhase(phase: Phase): APIPhase {
  const formattedPhase: APIPhase = {
    id: phase.id,
    name: phase.name,
    description: phase.description ?? undefined,
    speciesIds: phase.speciesIds as UUID[],
    diffusionCoefficients: phase.diffusionCoefficients ?? {},
    densities: phase.densities ?? {},
    otherProperties: phase.otherProperties,
    sourceObjectId: phase.sourceObjectId,
  };
  return formattedPhase;
}

/**
 * Converts a mechanism as defined by the backend to a mechanism as defined by the frontend.
 * This is intended to be called right after a backend request.
 *
 * APIMechanism -> Mechanism
 * @param apiMechanism
 */
export function apiToFrontendMechanism(apiMechanism: APIMechanism): Mechanism {
  const formattedMechanism: Mechanism = {
    id: apiMechanism.id,
    name: apiMechanism.name,
    description: apiMechanism.description ?? "",
    familyId: apiMechanism.familyId,
    speciesIds: apiMechanism.speciesIds,
    reactionIds: apiMechanism.reactionIds,
    phaseIds: apiMechanism.phaseIds,
    otherProperties: apiMechanism.otherProperties ?? undefined,
    sourceObjectId: apiMechanism.sourceObjectId,
    verified: apiMechanism.verified ?? false,
    verifiedDate: apiMechanism.verifiedDate ?? undefined,
    verifiedBy: apiMechanism.verifiedBy ?? undefined,
  };

  return formattedMechanism;
}

/**
 * Converts a mechanism as defined by the frontend to a mechanism as defined by the backend.
 * This is intended to be called right before a backend request.
 *
 * If the mechanism is not currently in the database, its id will default to '00000000-0000-0000-0000-000000000000'
 * This will not reflect its returned id when creating the mechanism
 *
 * Nested objects will be converted to shells with only the id being valid.
 * This will not add any nested object ids that aren't valid UUIDs
 *
 * Mechanism -> APIMechanism
 * @param apiMechanism
 */
export function frontendToAPIMechanism(
  mechanism: Mechanism,
  family: Family,
): APIMechanism {
  const formattedMechanism: APIMechanism = {
    id: mechanism.id,
    name: mechanism.name,
    description: mechanism.description ?? undefined,
    speciesIds: mechanism.speciesIds as UUID[],
    reactionIds: mechanism.reactionIds as UUID[],
    phaseIds: mechanism.phaseIds as UUID[],
    sourceObjectId: mechanism.sourceObjectId,
    familyId: family.id as UUID,
    otherProperties: mechanism.otherProperties,
    verified: mechanism.verified ?? false,
    verifiedDate: mechanism.verifiedDate ?? undefined,
    verifiedBy: mechanism.verifiedBy ?? undefined,
  };

  return formattedMechanism;
}

/**
 * Converts a species group as defined by the backend to a species group as
 * defined by the frontend.
 */
export function apiToFrontendSpeciesGroup(
  group: APISpeciesGroup,
): SpeciesGroup {
  return {
    id: group.id,
    name: group.name,
    description: group.description ?? null,
    sortOrder: group.sortOrder ?? null,
    speciesIds: group.speciesIds,
    sourceObjectId: group.sourceObjectId,
  };
}

/**
 * Converts a species group as defined by the frontend to a species group as
 * defined by the backend.
 */
export function frontendToAPISpeciesGroup(
  group: SpeciesGroup,
): APISpeciesGroup {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    sortOrder: group.sortOrder ?? null,
    speciesIds: group.speciesIds,
    sourceObjectId: group.sourceObjectId,
  };
}

/**
 * Converts a reaction group as defined by the backend to a reaction group as
 * defined by the frontend.
 */
export function apiToFrontendReactionGroup(
  group: APIReactionGroup,
): ReactionGroup {
  return {
    id: group.id,
    name: group.name,
    description: group.description ?? null,
    sortOrder: group.sortOrder ?? null,
    sourceObjectId: group.sourceObjectId,
  };
}

/**
 * Converts a reaction group as defined by the frontend to a reaction group as
 * defined by the backend.
 */
export function frontendToAPIReactionGroup(
  group: ReactionGroup,
): APIReactionGroup {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    sortOrder: group.sortOrder ?? null,
    sourceObjectId: group.sourceObjectId,
  };
}

/**
 * Converts a family as defined by the backend to a family as defined by the frontend.
 * This is intended to be called right after a backend request.
 *
 * This will not add any nested object ids that aren't valid UUIDs
 *
 * APIFamily -> Family
 * @param apiFamily
 */
export function apiToFrontendFamily(apiFamily: APIFamily): Family {
  const formattedFamily: Family = {
    id: apiFamily.id,
    name: apiFamily.name,
    description: apiFamily.description ?? "",
    isPublic: apiFamily.isPublic,
    isArchived: Boolean(apiFamily.isArchived),
    owner: apiFamily.owner,
    contributorIds: apiFamily.contributorIds ?? [],
    mechanisms: apiFamily.mechanisms.map((e) => apiToFrontendMechanism(e)),
    verifiedVersions: apiFamily.verifiedVersions ?? [],
    species: apiFamily.species.map((e) => apiToFrontendSpecies(e)),
    reactions: apiFamily.reactions.map((e) => apiToFrontendReaction(e)),
    phases: apiFamily.phases.map((e) => apiToFrontendPhase(e)),
    speciesGroups: (apiFamily.speciesGroups ?? []).map((e) =>
      apiToFrontendSpeciesGroup(e),
    ),
    reactionGroups: (apiFamily.reactionGroups ?? []).map((e) =>
      apiToFrontendReactionGroup(e),
    ),
    isInDatabase: true,
    isModified: false,
    isDeleted: false,
  };

  return formattedFamily;
}

/**
 * Converts a family as defined by the frontend to a family as defined by the backend.
 * This is intended to be called right before a backend request.
 *
 * Family -> APIFamily
 * @param family Family information to convert
 */
export function frontendToAPIFamily(
  family: Family,
  expand: boolean = true,
): APIFamily {
  if (!family.owner) {
    throw new Error("family owner is null");
  }

  const formattedFamily: APIFamily = {
    id: family.id,
    name: family.name,
    description: family.description,
    isPublic: family.isPublic ?? false,
    owner: family.owner,
    contributorIds: family.contributorIds ?? [],
    species: expand ? family.species.map((e) => frontendToAPISpecies(e)) : [],
    reactions: expand
      ? family.reactions.map((e) => frontendToAPIReaction(e))
      : [],
    phases: expand ? family.phases.map((e) => frontendToAPIPhase(e)) : [],
    speciesGroups: expand
      ? (family.speciesGroups ?? []).map((e) => frontendToAPISpeciesGroup(e))
      : [],
    reactionGroups: expand
      ? (family.reactionGroups ?? []).map((e) => frontendToAPIReactionGroup(e))
      : [],
    mechanisms: expand
      ? family.mechanisms.map((e) => frontendToAPIMechanism(e, family))
      : [],
    saveNote: family.saveNote,
  };

  return formattedFamily;
}

/**
 * Uploads a *new* family to the backend
 * @param family
 * @returns Family with updated UUIDs of each object
 */
export async function uploadFamily(
  family: Family,
  owner: APIUser,
): Promise<Family> {
  const created = await createFamily(
    frontendToAPIFamily({ ...family, owner }, true),
  );
  removeFamilyLocally(family);
  return apiToFrontendFamily(await getFamily(created.id as UUID));
}

/**
 * Saves any changes made to the family to the backend
 * @param family
 * @param saveNote Optional note/comment for this save to record in audit history
 * @throws HTTP errors
 * @returns Family with updated UUIDs of objects
 */
export async function saveFamilyChanges(
  family: Family,
  saveNote?: string,
): Promise<Family> {
  // Don't make a network request if the family has not been modified
  if (!family.isModified) {
    return family;
  }

  if (!family.isInDatabase) {
    throw new Error(
      "Cannot save family not currently in database (did you mean 'uploadFamily()'?)",
    );
  }

  const payload = frontendToAPIFamily(family, true);
  if (saveNote !== undefined) {
    payload.saveNote = saveNote;
  }
  await updateFamily(payload);
  return apiToFrontendFamily(await getFamily(family.id as UUID));
}
