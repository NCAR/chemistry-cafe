import { UUID } from "crypto";
import { RateUnits } from "../helpers/rateUnits";
import { ActivationParameter } from "../helpers/activationEnergy";

export interface APIUser {
  id: UUID;
  username: string;
  firstName?: string;
  lastName?: string;
  role: string;
  email?: string | null;
  createdDate?: string;
  googleId?: string | null;
  orcidId?: string | null;
}

export interface APIPendingRegistration {
  provider: string;
  email?: string | null;
  suggestedUsername?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

export interface APIUsernameAvailability {
  available: boolean;
  message: string;
}

export interface APIRegisterUser {
  username: string;
  firstName?: string | null;
  lastName?: string | null;
}

export interface APIUserPreferences {
  userId?: UUID;
  arrheniusRateUnits: RateUnits;
  branchedRateUnits: RateUnits;
  taylorSeriesRateUnits: RateUnits;
  ternaryChemicalActivationRateUnits: RateUnits;
  ternaryChemicalActivationJpl19RateUnits: RateUnits;
  troeRateUnits: RateUnits;
  tunnelingRateUnits: RateUnits;
  activationParameter: ActivationParameter;
}

export interface APIVerifiedMechanismVersion {
  id: UUID;
  familyId: UUID;
  familyVersionId: UUID;
  sourceMechanismId?: UUID | null;
  mechanismId: UUID;
  name: string;
  notes?: string | null;
  verifiedDate: string;
  verifierId: UUID;
  verifierUsername: string;
  verifierName?: string | null;
  isDeprecated: boolean;
  deprecationReason?: string | null;
  deprecatedDate?: string | null;
  deprecatedByUsername?: string | null;
  betterVersionId?: UUID | null;
  isArchived: boolean;
  archivedDate?: string | null;
  archivedByUsername?: string | null;
  originalFamilyName?: string | null;
  originalOwnerUsername?: string | null;
}

export interface APIArchivedVerifiedVersion {
  mechanismId: UUID;
  familyId: UUID;
  familyVersionId: UUID;
  name: string;
  description?: string | null;
  originalFamilyName: string;
  originalOwnerUsername?: string | null;
  verifierUsername?: string | null;
  verifiedDate?: string | null;
  notes?: string | null;
  isDeprecated: boolean;
  deprecationReason?: string | null;
  betterVersionId?: string | null;
}

export interface VerifyMechanismRequest {
  name?: string;
  note?: string;
}

export interface DeprecateMechanismRequest {
  reason?: string;
  betterVersionId?: UUID;
}

export interface ArchiveMechanismRequest {
  isArchived: boolean;
}

export interface APIFamily {
  id: UUID;
  createdDate?: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  isArchived?: boolean;
  owner: APIUser;
  contributorIds?: Array<UUID>;
  contributors?: Array<APIFamilyContributor>;
  species: Array<APISpecies>;
  reactions: Array<APIReaction>;
  phases: Array<APIPhase>;
  speciesGroups?: Array<APISpeciesGroup>;
  reactionGroups?: Array<APIReactionGroup>;
  mechanisms: Array<APIMechanism>;
  verifiedVersions?: Array<APIVerifiedMechanismVersion>;
  saveNote?: string;
}

/** The small form of a family that GET /families/summary gives. */
export interface APIFamilySummary {
  id: UUID;
  owner: APIUser | null;
  contributorIds: Array<UUID>;
  name: string;
  description: string | null;
  isPublic: boolean;
  currentVersionId: UUID | null;
  mechanisms: Array<{
    id: UUID;
    name: string;
    description: string | null;
    reactionCount: number;
    verified: boolean;
    verifiedDate: string | null;
    verifiedBy: string | null;
    verifiedVersionCount: number;
    lastVerifiedDate: string | null;
  }>;
  species: Array<{ name: string; description: string | null }>;
  reactions: Array<{
    name: string;
    description: string | null;
    reactionType: string;
  }>;
}

export type ContributorRole = "Viewer" | "Editor" | "Owner";

export interface APIFamilyContributor {
  userId: UUID;
  role: ContributorRole;
  email?: string | null;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

export interface AddFamilyContributorRequest {
  username: string;
  role: ContributorRole;
}

export interface UpdateFamilyContributorRequest {
  userId?: UUID;
  role: ContributorRole;
}

export interface APISpecies {
  absoluteTolerance?: number;
  constantConcentration?: number;
  constantMixingRatio?: number;
  createdDate?: string;
  description?: string | null;
  id: UUID;
  sourceObjectId?: UUID | null;
  isThirdBody?: boolean;
  molecularWeight?: number;
  otherProperties?: Record<string, unknown>;
  name: string;
  updatedDate?: string;
}

export interface APIReaction {
  id: UUID;
  sourceObjectId?: UUID | null;
  createdDate?: string;
  updatedDate?: string;
  name: string;
  reactionType: string;
  description?: string;
  // Dedicated Arrhenius parameters. Present only for ARRHENIUS reactions.
  arrhenius?: {
    a?: number | null;
    b?: number | null;
    c?: number | null;
    ea?: number | null;
    d?: number | null;
    e?: number | null;
  } | null;
  // Dedicated Tunneling parameters. Present only for TUNNELING reactions.
  tunneling?: {
    a?: number | null;
    b?: number | null;
    c?: number | null;
  } | null;
  // Dedicated Troe parameters. Present only for TROE reactions.
  troe?: {
    k0A?: number | null;
    k0B?: number | null;
    k0C?: number | null;
    kinfA?: number | null;
    kinfB?: number | null;
    kinfC?: number | null;
    fc?: number | null;
    n?: number | null;
  } | null;
  // Dedicated Ternary Chemical Activation parameters. Present only for
  // TERNARY_CHEMICAL_ACTIVATION reactions.
  ternaryChemicalActivation?: {
    k0A?: number | null;
    k0B?: number | null;
    k0C?: number | null;
    kinfA?: number | null;
    kinfB?: number | null;
    kinfC?: number | null;
    fc?: number | null;
    n?: number | null;
  } | null;
  // Dedicated JPL-19 Ternary Chemical Activation parameters. Present only for
  // TERNARY_CHEMICAL_ACTIVATION_JPL19 reactions.
  ternaryChemicalActivationJpl19?: {
    k0A?: number | null;
    k0B?: number | null;
    k0C?: number | null;
    k0D?: number | null;
    kinfA?: number | null;
    kinfB?: number | null;
    kinfC?: number | null;
    kinfD?: number | null;
    kintA?: number | null;
    kintB?: number | null;
    kintC?: number | null;
    kintD?: number | null;
    fc?: number | null;
    n?: number | null;
  } | null;
  // Dedicated Branched (no RO2) parameters. Present only for
  // BRANCHED_NO_RO2 reactions.
  branched?: {
    x?: number | null;
    y?: number | null;
    a0?: number | null;
    n?: number | null;
  } | null;
  // Dedicated Taylor Series parameters. Present only for TAYLOR_SERIES
  // reactions.
  taylorSeries?: {
    a?: number | null;
    b?: number | null;
    c?: number | null;
    ea?: number | null;
    d?: number | null;
    e?: number | null;
    taylorCoefficients?: Array<number> | null;
  } | null;
  // Dedicated Surface parameters. Present only for SURFACE reactions.
  surface?: {
    reactionProbability?: number | null;
  } | null;
  // Dedicated Emission parameters. Present only for EMISSION reactions.
  emission?: {
    scalingFactor?: number | null;
  } | null;
  // Dedicated First Order Loss parameters. Present only for
  // FIRST_ORDER_LOSS reactions.
  firstOrderLoss?: {
    scalingFactor?: number | null;
  } | null;
  // Dedicated Photolysis parameters. Present only for PHOTOLYSIS reactions.
  photolysis?: {
    scalingFactor?: number | null;
  } | null;
  // Dedicated User Defined parameters. Present only for USER_DEFINED
  // reactions.
  userDefined?: {
    scalingFactor?: number | null;
  } | null;
  reactants: Array<APIReactant>;
  products: Array<APIProduct>;
  gasPhaseId?: UUID | null;
  gasPhaseSpeciesId?: UUID | null;
  reactionGroupId?: UUID | null;
  otherProperties?: Record<string, unknown>;
}

export interface APIReactant {
  speciesId: UUID;
  coefficient: number;
}

export interface APIProduct {
  speciesId: UUID;
  coefficient: number;
  branch?: string;
}

export interface APIPhase {
  id: UUID;
  sourceObjectId?: UUID | null;
  createdDate?: string;
  updatedDate?: string;
  name: string;
  description?: string;
  speciesIds: Array<UUID>;
  diffusionCoefficients?: Record<UUID, number>;
  densities?: Record<UUID, number>;
  otherProperties?: Record<string, unknown>;
}

export interface APISpeciesGroup {
  id: UUID;
  sourceObjectId?: UUID | null;
  name: string;
  description?: string | null;
  sortOrder?: number | null;
  speciesIds: Array<UUID>;
}

export interface APIReactionGroup {
  id: UUID;
  sourceObjectId?: UUID | null;
  name: string;
  description?: string | null;
  sortOrder?: number | null;
}

export interface APIMechanism {
  id: UUID;
  sourceObjectId?: UUID | null;
  createdDate?: string;
  updatedDate?: string;
  name: string;
  description?: string;
  speciesIds: Array<UUID>;
  reactionIds: Array<UUID>;
  phaseIds: Array<UUID>;
  otherProperties?: Record<string, unknown>;
  verified?: boolean;
  verifiedDate?: string | null;
  verifiedBy?: string | null;
  familyId: UUID;
}
