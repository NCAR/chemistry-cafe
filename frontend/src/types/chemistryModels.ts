import { UUID } from "crypto";
import { APIFamilyContributor, APIUser } from "../API/API_Interfaces";
import { mechanismConfiguration } from "@ncar/musica";
import { TypeMap } from "../helpers/importExportHelpers.ts";
import { generateID } from "../helpers/localFamilies.ts";
const { reactionTypes, Mechanism } = mechanismConfiguration;

/**
 * Represents a species utilized on the frontend. A species is a substance which can take on any name.
 */
export type Species = {
  /** Absolute tolerance */
  absoluteTolerance?: number;

  /** Constant concentration [mol m-3] */
  constantConcentration?: number;

  /** Constant mixing ratio [mol mol-1] */
  constantMixingRatio?: number;

  /** Description of the species */
  description: string | null;

  /** ID stored in the SQL database. If this is not in the database, this is used for frontend purposes */
  id: UUID;

  /** If this is a third body (commonly called M) */
  isThirdBody?: boolean;

  /** Molecular weight [kg mol-1] */
  molecularWeight?: number;

  /** Name of the species */
  name: string;

  /** Source object ID if this species was copied from another species (e.g. for a verified version snapshot) */
  sourceObjectId?: UUID | null;

  /** Optional, additional properties for the species which are not defined in the mechanism configuration schema but can be queried for in musica */
  otherProperties?: Record<string, unknown>;
};
export type ExportSpecies = Omit<Species, "sourceObjectId" | "id">;
export const SpeciesTypeMap = new TypeMap<ExportSpecies>({
  absoluteTolerance: ["number", "undefined"],
  constantConcentration: ["number", "undefined"],
  constantMixingRatio: ["number", "undefined"],
  description: ["string", "null"],
  isThirdBody: ["boolean", "undefined"],
  molecularWeight: ["number", "undefined"],
  name: ["string"],
  otherProperties: ["object", "undefined"],
})
  .setConv(
    (val, family?: Family) => {
      const speciesMap =
        family &&
        new Map<string, UUID>(family.species.map((v) => [v.name, v.id]));
      // A name can be in the file only one time. Row 1 is the header.
      const names = new Set<string>();
      val.forEach((v, i) => {
        if (names.has(v.name))
          throw new Error(`Row ${i + 2}: the name "${v.name}" is repeated.`);
        names.add(v.name);
      });
      return val.map(
        (v) => (
          ((v as Species).id = speciesMap?.get(v.name) ?? generateID()),
          v as Species
        ),
      );
    },
    (val) => {
      return val;
    },
  )
  .setUnits({
    molecularWeight: "kg mol-1",
    constantConcentration: "mol m-3",
    constantMixingRatio: "mol mol-1",
  });

/**
 * Represents a value that the reaction may have.
 */
export type ReactionAttribute = {
  /** Human-readable name of the property */
  name?: string;

  /** The unit of the specific attribute. This can be empty if unitless. */
  units?: string;

  /** Value of the property. This is *usually* numerical */
  value: number | number[] | string;

  /** Used when the value is a string (This is not stored in the database) */
  options?: Array<string>;
};

export type ReactionTypeName =
  | typeof reactionTypes.Arrhenius.type
  | typeof reactionTypes.Branched.type
  | typeof reactionTypes.Emission.type
  | typeof reactionTypes.FirstOrderLoss.type
  | typeof reactionTypes.Photolysis.type
  | typeof reactionTypes.Surface.type
  | typeof reactionTypes.TaylorSeries.type
  | typeof reactionTypes.TernaryChemicalActivation.type
  | typeof reactionTypes.TernaryChemicalActivationJPL19.type
  | typeof reactionTypes.Troe.type
  | typeof reactionTypes.Tunneling.type
  | typeof reactionTypes.UserDefined.type;

/**
 * Represents a generic reaction on the frontend.
 * A reaction is a collection of starting species and ending species as well as any specific properties or variable values.
 */
export type Reaction = {
  /** ID stored in the SQL database. If this is not in the database, this is used for frontend purposes */
  id: UUID;

  /** Name of the reaction that the user sees*/
  name: string;

  /** Description of the reaction */
  description: string | null;

  /** Type of the reaction. This determines what other properties the reaction should have */
  type: ReactionTypeName;

  /** ID for the gas phase in which the reaction occurs */
  gasPhaseId?: UUID;

  /** Optional id for the gas phase species. Required in certain reactions */
  gasPhaseSpeciesId?: UUID;

  /** ID of the reaction group of the reaction. A reaction without a group has no value */
  reactionGroupId?: UUID;

  /** List of reactants in the reaction */
  reactants: Array<Reactant>;

  /** List of products in the reaction. These can be part of different branches */
  products: Array<Product>;

  /** Special attributes related to the reaction */
  attributes: {
    [key: string]: ReactionAttribute;
  };

  /** Source object ID if this reaction was copied from another reaction */
  sourceObjectId?: UUID | null;

  /** Optional, additional properties for the reactions which are not defined in the mechanism configuration schema but can be queried for in musica */
  otherProperties?: Record<string, unknown>;
};
export type Reactant = {
  speciesId: UUID;
  coefficient: number;
};

export type Product = {
  speciesId: UUID;
  coefficient: number;
  branch?: string;
};

/**
 * Represents a generic phase on the frontend.
 * A phase is a collection of species that react together.
 */
export type Phase = {
  /** ID stored in the SQL database */
  id: UUID;

  /** Name of the phase */
  name: string;

  /** Description of the phase */
  description: string | null;

  /** Species involved in the phase */
  speciesIds: Array<UUID>;

  /**
   * Diffusion coefficient [m2 s-1] of each member species, by species id.
   * A species without a value has no key.
   */
  diffusionCoefficients?: Record<UUID, number>;

  /**
   * Density [kg m-3] of each member species, by species id.
   * A species without a value has no key.
   */
  densities?: Record<UUID, number>;

  /** Source object ID if this phase was copied from another phase */
  sourceObjectId?: UUID | null;

  /** Optional, additional properties for the phases which are not defined in the mechanism configuration schema but can be queried for in musica */
  otherProperties?: Record<string, unknown>;
};

/**
 * Represents a named group of species in a family, for example "VOC".
 * A species can be in more than one group. A group has no effect on a mechanism.
 */
export type SpeciesGroup = {
  /** ID stored in the SQL database */
  id: UUID;

  /** Name of the group. Two species groups of one family cannot have the same name */
  name: string;

  /** Description of the group */
  description: string | null;

  /** Position of the group in a list. A lower value comes first */
  sortOrder?: number | null;

  /** Species in the group */
  speciesIds: Array<UUID>;

  /** Source object ID if this group was copied from another group */
  sourceObjectId?: UUID | null;
};

/**
 * Represents a named group of reactions in a family, for example "odd-oxygen".
 * A reaction refers to its group with Reaction.reactionGroupId.
 * A group has no effect on a mechanism.
 */
export type ReactionGroup = {
  /** ID stored in the SQL database */
  id: UUID;

  /** Name of the group. Two reaction groups of one family cannot have the same name */
  name: string;

  /** Description of the group */
  description: string | null;

  /** Position of the group in a list. A lower value comes first */
  sortOrder?: number | null;

  /** Source object ID if this group was copied from another group */
  sourceObjectId?: UUID | null;
};

/**
 * Represents a verified mechanism version snapshot.
 */
export type VerifiedMechanismVersion = {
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
};

/**
 * Represents a mechanism on the frontend.
 * A mechanism is a subset of a families species and reactions.
 * Mechanisms also contain information about different reaction phases.
 */
export type Mechanism = {
  /** ID stored in the SQL database. If this is not in the database, this is used for frontend purposes */
  id: UUID;

  /** Name of the mechanism */
  name: string;

  /** Description of the mechanism */
  description: string | null;

  /** Id of the family on the frontend this mechanism is a part of */
  familyId: UUID;

  /** Species ids associated with the mechanism */
  speciesIds: Array<UUID>;

  /** Reaction ids associated with the mechanism */
  reactionIds: Array<UUID>;

  /** Phase ids associated with the mechanism */
  phaseIds: Array<UUID>;

  /** Source object ID if this mechanism was copied from another mechanism */
  sourceObjectId?: UUID | null;

  /** Optional, additional properties for the mechanisms which are not defined in the mechanism configuration schema but can be queried for in musica */
  otherProperties?: Record<string, unknown>;

  /** Indicates whether the mechanism is verified */
  verified?: boolean;

  /** Date when the mechanism was verified (ISO string) */
  verifiedDate?: string | null;

  /** Name or username of the verifier */
  verifiedBy?: string | null;
};

/**
 * Represents a family on the frontend.
 * A family is an encompassing collection of species, reactions, and mechanisms.
 * Families represent an entire chemistry model.
 */
export type Family = {
  /** ID stored in the SQL database. If this object is not stored in the database, this is used for frontend purposes */
  id: UUID;

  /** Name of the family */
  name: string;

  /** Description of the family */
  description: string;

  /** If the family is public */
  isPublic: boolean;

  /** If the family is an archived container for deleted families' verified versions */
  isArchived?: boolean;

  /** API definition of the owner of the family */
  owner: APIUser | null;

  /** SQL ids of the contributors to the family */
  contributorIds?: Array<UUID>;

  /** Contributors to the family with their roles */
  contributors?: Array<APIFamilyContributor>;

  /** Mechanisms inside the family */
  mechanisms: Array<Mechanism>;

  /** Verified mechanism versions associated with the family */
  verifiedVersions?: Array<VerifiedMechanismVersion>;

  /** Species inside the family */
  species: Array<Species>;

  /** Reactions inside the family */
  reactions: Array<Reaction>;

  /** Phases inside the family */
  phases: Array<Phase>;

  /** Species groups inside the family. A family without groups can omit this */
  speciesGroups?: Array<SpeciesGroup>;

  /** Reaction groups inside the family. A family without groups can omit this */
  reactionGroups?: Array<ReactionGroup>;

  /** Determines whether the family has been modified from its original state */
  isModified?: boolean;

  /** Determines if the family has been marked for deletion */
  isDeleted?: boolean;

  /** Determines if the family is in the database */
  isInDatabase?: boolean;

  /** Optional save note for audit history */
  saveNote?: string;
};

/** A mechanism as the browse page shows it. */
export type MechanismSummary = Pick<
  Mechanism,
  "id" | "name" | "description" | "verified" | "verifiedDate" | "verifiedBy"
> & {
  /** The number of reactions in the mechanism */
  reactionCount: number;
  /** The number of verified versions that are not archived */
  verifiedVersionCount?: number;
  /** The date of the newest verified version that is not archived (ISO string) */
  lastVerifiedDate?: string | null;
};

/**
 * The small form of a family that the browse page uses. It has the text that
 * the browse search looks at, but not the full species and reactions. Load
 * the full family before an edit, a copy, or a download.
 */
export type FamilySummary = Pick<
  Family,
  | "id"
  | "name"
  | "description"
  | "isPublic"
  | "owner"
  | "contributorIds"
  | "contributors"
  | "isInDatabase"
> & {
  mechanisms: Array<MechanismSummary>;
  species: Array<{ name: string; description: string | null }>;
  reactions: Array<{
    name: string;
    description: string | null;
    type: string;
  }>;
};

/**
 * All reaction types that are fully supported by the application.
 * Other reaction types may be imported via a file, but haven't been fully tested.
 */
export const supportedReactionTypes: Array<ReactionTypeName> = [
  reactionTypes.Arrhenius.type,
  reactionTypes.Branched.type,
  reactionTypes.Emission.type,
  reactionTypes.FirstOrderLoss.type,
  reactionTypes.Photolysis.type,
  reactionTypes.Surface.type,
  reactionTypes.TaylorSeries.type,
  reactionTypes.TernaryChemicalActivation.type,
  reactionTypes.TernaryChemicalActivationJPL19.type,
  reactionTypes.Troe.type,
  reactionTypes.Tunneling.type,
  reactionTypes.UserDefined.type,
];

/**
 * Represents all attributes configurable by the user for each reaction type.
 * The unit of a parameter with a concentration unit depends on the reactants
 * and on the display units of the user, so it is not set here. See
 * helpers/rateUnits.ts.
 */
export const reactionAttributeOptions: {
  [Type in ReactionTypeName | "NONE"]: Record<string, ReactionAttribute>;
} = {
  NONE: {},
  ARRHENIUS: {
    A: { value: 0.0 },
    B: { value: 0.0 },
    // A reaction stores Ea or C, with C = -Ea / k_B. The UI shows the one that
    // the user enters. See helpers/activationEnergy.ts.
    Ea: { units: "J", value: 0.0 },
    C: { units: "K", value: 0.0 },
    D: { units: "K", value: 0.0 },
    E: { units: "Pa-1", value: 0.0 },
  },
  BRANCHED_NO_RO2: {
    X: { value: 0.0 },
    Y: { units: "K", value: 0.0 },
    a0: { value: 0.0 },
    n: { value: 0.0 },
  },
  EMISSION: {
    scalingFactor: { name: "Scaling Factor", value: 0.0 },
  },
  FIRST_ORDER_LOSS: {
    scalingFactor: { name: "Scaling Factor", value: 0.0 },
  },
  PHOTOLYSIS: {
    scalingFactor: { name: "Scaling Factor", value: 0.0 },
  },
  SURFACE: {
    reactionProbability: { name: "Reaction Probability", value: 0.0 },
  },
  TAYLOR_SERIES: {
    A: { value: 0.0 },
    B: { value: 0.0 },
    // A reaction stores Ea or C, with C = -Ea / k_B. The UI shows the one that
    // the user enters. See helpers/activationEnergy.ts.
    Ea: { units: "J", value: 0.0 },
    C: { units: "K", value: 0.0 },
    D: { units: "K", value: 0.0 },
    E: { units: "Pa-1", value: 0.0 },
    taylorCoefficients: { name: "Taylor Coefficients", value: [] },
  },
  TERNARY_CHEMICAL_ACTIVATION: {
    k0A: { name: "k0 A", value: 0.0 },
    k0B: { name: "k0 B", value: 0.0 },
    k0C: { name: "k0 C", units: "K", value: 0.0 },
    kinfA: { name: "kinf A", value: 0.0 },
    kinfB: { name: "kinf B", value: 0.0 },
    kinfC: { name: "kinf C", units: "K", value: 0.0 },
    Fc: { value: 0.0 },
    N: { value: 0.0 },
  },
  // Each of k0, kinf, and kint is A * (T / D)^B * exp(C / T). D is a
  // reference temperature.
  TERNARY_CHEMICAL_ACTIVATION_JPL19: {
    k0A: { name: "k0 A", value: 0.0 },
    k0B: { name: "k0 B", value: 0.0 },
    k0C: { name: "k0 C", units: "K", value: 0.0 },
    k0D: { name: "k0 D", units: "K", value: 298.0 },
    kinfA: { name: "kinf A", value: 0.0 },
    kinfB: { name: "kinf B", value: 0.0 },
    kinfC: { name: "kinf C", units: "K", value: 0.0 },
    kinfD: { name: "kinf D", units: "K", value: 298.0 },
    kintA: { name: "kint A", value: 0.0 },
    kintB: { name: "kint B", value: 0.0 },
    kintC: { name: "kint C", units: "K", value: 0.0 },
    kintD: { name: "kint D", units: "K", value: 298.0 },
    Fc: { value: 0.6 },
    N: { value: 1.0 },
  },
  TROE: {
    k0A: { name: "k0 A", value: 0.0 },
    k0B: { name: "k0 B", value: 0.0 },
    k0C: { name: "k0 C", units: "K", value: 0.0 },
    kinfA: { name: "kinf A", value: 0.0 },
    kinfB: { name: "kinf B", value: 0.0 },
    kinfC: { name: "kinf C", units: "K", value: 0.0 },
    Fc: { value: 0.0 },
    N: { value: 0.0 },
  },
  TUNNELING: {
    A: { value: 0.0 },
    B: { units: "K", value: 0.0 },
    C: { units: "K3", value: 0.0 },
  },
  USER_DEFINED: {
    scalingFactor: { name: "Scaling Factor", value: 0.0 },
  },
};

export enum ReactionSpeciesCount {
  NONE = "NONE",
  ONE = "ONE",
  MANY = "MANY",
}

/**
 * Properties that may or may not exist for a specific reaction.
 * These specify properties that are generic enough to exist on various reaction types, but not all.
 */
export type ReactionConfiguration = {
  reactantCount: ReactionSpeciesCount;
  productCount: ReactionSpeciesCount;
  hasGasPhaseSpecies: boolean;
  branches?: Array<string>;
};

/**
 * Specific properties for different reaction types.
 * This is used for reference to create a correct UI and serialize reactions correctly.
 */
export const reactionConfigurations: {
  [Type in ReactionTypeName | "NONE"]: ReactionConfiguration;
} = Object.freeze({
  NONE: {
    reactantCount: ReactionSpeciesCount.NONE,
    productCount: ReactionSpeciesCount.NONE,
    hasGasPhaseSpecies: false,
  },
  ARRHENIUS: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  BRANCHED_NO_RO2: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
    branches: ["alkoxy", "nitrate"],
  },
  EMISSION: {
    reactantCount: ReactionSpeciesCount.NONE,
    productCount: ReactionSpeciesCount.ONE,
    hasGasPhaseSpecies: false,
  },
  FIRST_ORDER_LOSS: {
    reactantCount: ReactionSpeciesCount.ONE,
    productCount: ReactionSpeciesCount.NONE,
    hasGasPhaseSpecies: false,
  },
  PHOTOLYSIS: {
    reactantCount: ReactionSpeciesCount.ONE,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  SURFACE: {
    reactantCount: ReactionSpeciesCount.NONE,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: true,
    branches: ["gas-phase"],
  },
  TAYLOR_SERIES: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  TERNARY_CHEMICAL_ACTIVATION: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  TERNARY_CHEMICAL_ACTIVATION_JPL19: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  TROE: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  TUNNELING: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
  USER_DEFINED: {
    reactantCount: ReactionSpeciesCount.MANY,
    productCount: ReactionSpeciesCount.MANY,
    hasGasPhaseSpecies: false,
  },
});

export type ChangeAction = "Added" | "Updated" | "Deleted";
export type ChangeTargetType =
  | "Family"
  | "Species"
  | "Reaction"
  | "Phase"
  | "Mechanism";

export type ChangeEntry = {
  id: UUID;
  changeSetId: UUID;
  targetType: ChangeTargetType;
  targetId: UUID;
  targetName: string;
  action: ChangeAction;
  before?: string | null;
  after?: string | null;
};

export type ChangeSet = {
  id: UUID;
  familyId: UUID;
  userId?: UUID | null;
  user?: APIUser | null;
  timestamp: string;
  note?: string | null;
  entries: Array<ChangeEntry>;
};
