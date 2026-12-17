import { mechanismConfiguration } from "@ncar/musica";
import {
  Family,
  Mechanism,
  Phase,
  Product,
  Reactant,
  Reaction,
  ReactionTypeName,
  Species,
} from "../types/chemistryModels";
import { generateID } from "./localFamilies";
import { UUID } from "crypto";

/* Wrap @ncar/musica types for use in chemistry cafe.
 *
 * import/export is done by the musica library. On export we build musica
 * objects from the chemistry-cafe Family/Mechanism model and let musica
 * serialize; on import, we translate musica types to chemsitry cafe data models
 */

const {
  types,
  reactionTypes,
  Mechanism: MusicaMechanism,
} = mechanismConfiguration;

type MusicaReaction = InstanceType<
  (typeof reactionTypes)[keyof typeof reactionTypes]
>;

// TERNARY_CHEMICAL_ACTIVATION_JPL19 needs version 1.4 or newer.
const V1_VERSION = "1.4.0";

/** Convert a value to a number. */
const num = (value: unknown, fallback: number): number =>
  value === undefined || value === null || value === ""
    ? fallback
    : Number(value);

/**
 * Reads the other properties of an object from a parsed configuration. Each
 * key that starts with "__" is an other property. The "__" is removed, and
 * the value stays as it is, also when it is a nested object or an array.
 * Gives undefined when the object has no other properties.
 */
const readOtherProperties = (
  obj: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  const entries = Object.entries(obj)
    .filter(([key]) => key.startsWith("__"))
    .map(([key, value]): [string, unknown] => [key.slice(2), value]);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

/** Build a reaction.attributes object from a params record, dropping undefined. */
const attrsFromParams = (
  params: Record<string, number | number[] | string | undefined>,
): Reaction["attributes"] => {
  const attributes: Reaction["attributes"] = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    attributes[key] = { value };
  }
  return attributes;
};

// ── identity bridge (export direction) ───────────────────────
type NameResolver = (id: string) => string;
type ExportCtx = { speciesName: NameResolver; phaseName: NameResolver };

function componentsToMusica(items: Array<Reactant | Product>, ctx: ExportCtx) {
  return items.map(
    (item) =>
      new types.ReactionComponent({
        name: ctx.speciesName(String(item.speciesId)),
        coefficient: item.coefficient,
      }),
  );
}

/** Map a list of wire components ({ name, coefficient }) to editable products,
 * temporarily storing the species *name* in speciesId (linked to an id later). */
function componentsFromJSON(
  arr: Array<{ name?: string; coefficient?: number }> = [],
  branch?: string,
): Product[] {
  return arr.map((c) => ({
    // Temporarily stash the species name; linkComponentIds rewrites it to the id.
    speciesId: (c.name ?? "") as UUID,
    coefficient: c.coefficient ?? 1,
    ...(branch ? { branch } : {}),
  }));
}

// ── per-reaction-type registry ───────────────────────────────
type ReactionAdapter = {
  toMusica: (reaction: Reaction, ctx: ExportCtx) => MusicaReaction;
  fromMusica: (json: Record<string, any>) => Reaction;
};

const ARRHENIUS: ReactionAdapter = {
  toMusica: (r, ctx) => {
    const ea = r.attributes["Ea"]?.value;
    return new reactionTypes.Arrhenius({
      name: r.name,
      A: num(r.attributes["A"]?.value, 1.0),
      B: num(r.attributes["B"]?.value, 0.0),
      // C and Ea are mutually exclusive (see chemistry-cafe PR #166).
      ...(ea !== undefined && ea !== ""
        ? { Ea: num(ea, 0) }
        : { C: num(r.attributes["C"]?.value, 0) }),
      D: num(r.attributes["D"]?.value, 300.0),
      E: num(r.attributes["E"]?.value, 0.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    });
  },

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.Arrhenius.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      A: json.A,
      B: json.B,
      // The reaction keeps the one of Ea and C that the parser gives.
      Ea: json.Ea,
      C: json.C,
      D: json.D,
      E: json.E,
    }),
    reactants: componentsFromJSON(json.reactants),
    products: componentsFromJSON(json.products),
  }),
};

const BRANCHED_NO_RO2: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.Branched({
      name: r.name,
      X: num(r.attributes["X"]?.value, 0),
      Y: num(r.attributes["Y"]?.value, 0),
      a0: num(r.attributes["a0"]?.value, 0),
      n: num(r.attributes["n"]?.value, 0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      nitrate_products: componentsToMusica(
        r.products.filter((p) => p.branch === "nitrate"),
        ctx,
      ),
      alkoxy_products: componentsToMusica(
        r.products.filter((p) => p.branch === "alkoxy"),
        ctx,
      ),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.Branched.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      X: json.X,
      Y: json.Y,
      a0: json.a0,
      n: json.n,
    }),
    reactants: componentsFromJSON(json.reactants),
    products: [
      ...componentsFromJSON(json["nitrate products"], "nitrate"),
      ...componentsFromJSON(json["alkoxy products"], "alkoxy"),
    ],
  }),
};

const EMISSION: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.Emission({
      name: r.name,
      scaling_factor: num(r.attributes["scalingFactor"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      products: componentsToMusica(r.products, ctx),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.Emission.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      scalingFactor: json["scaling factor"],
    }),
    reactants: [],
    products: componentsFromJSON(json.products),
  }),
};

const FIRST_ORDER_LOSS: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.FirstOrderLoss({
      name: r.name,
      scaling_factor: num(r.attributes["scalingFactor"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.FirstOrderLoss.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      scalingFactor: json["scaling factor"],
    }),
    reactants: componentsFromJSON(json.reactants),
    products: [],
  }),
};

const PHOTOLYSIS: ReactionAdapter = {
  toMusica: (r, ctx) => {
    return new reactionTypes.Photolysis({
      name: r.name,
      scaling_factor: num(r.attributes["scalingFactor"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    });
  },

  fromMusica: (json) => {
    let obj = {
      id: generateID(),
      name: json.name ?? "",
      description: null,
      gasPhaseId: json["gas phase"] ?? undefined,
      type: reactionTypes.Photolysis.type,
      attributes: attrsFromParams({
        scalingFactor: json["scaling factor"],
      }),
      reactants: componentsFromJSON(json.reactants),
      products: componentsFromJSON(json.products),
    };
    return obj;
  },
};

const SURFACE: ReactionAdapter = {
  toMusica: (r, ctx) => {
    return new reactionTypes.Surface({
      name: r.name,
      reaction_probability: num(
        r.attributes["reactionProbability"]?.value,
        1.0,
      ),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      gas_phase_species: new types.ReactionComponent({
        name: ctx.speciesName(String(r.gasPhaseSpeciesId)),
      }),
      gas_phase_products: componentsToMusica(
        r.products.filter((p) => p.branch === "gas-phase"),
        ctx,
      ),
    });
  },

  fromMusica: (json) => {
    return {
      id: generateID(),
      name: json.name ?? "",
      description: null,
      type: reactionTypes.Surface.type,
      gasPhaseId: json["gas phase"] ?? undefined,
      attributes: attrsFromParams({
        reactionProbability: json["reaction probability"],
      }),
      reactants: [],
      products: componentsFromJSON(json["gas-phase products"], "gas-phase"),
      gasPhaseSpeciesId: json["gas-phase species"],
    };
  },
};

const TAYLOR_SERIES: ReactionAdapter = {
  toMusica: (r, ctx) => {
    const ea = r.attributes["Ea"]?.value;
    return new reactionTypes.TaylorSeries({
      name: r.name,
      A: num(r.attributes["A"]?.value, 1.0),
      B: num(r.attributes["B"]?.value, 0.0),
      ...(ea !== undefined && ea !== ""
        ? { Ea: num(ea, 0) }
        : { C: num(r.attributes["C"]?.value, 0) }),
      D: num(r.attributes["D"]?.value, 300.0),
      E: num(r.attributes["E"]?.value, 0.0),
      taylor_coefficients: r.attributes["taylorCoefficients"]
        ?.value as number[],
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    });
  },

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.TaylorSeries.type,
    attributes: attrsFromParams({
      A: json.A,
      B: json.B,
      // The reaction keeps the one of Ea and C that the parser gives.
      Ea: json.Ea,
      C: json.C,
      D: json.D,
      E: json.E,
      taylorCoefficients: json["taylor coefficients"] as number[],
    }),
    gasPhaseId: json["gas phase"] ?? undefined,
    reactants: componentsFromJSON(json.reactants),
    products: componentsFromJSON(json.products),
  }),
};

const TERNARY_CHEMICAL_ACTIVATION: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.TernaryChemicalActivation({
      name: r.name,
      k0_A: num(r.attributes["k0A"]?.value, 1.0),
      k0_B: num(r.attributes["k0B"]?.value, 0.0),
      k0_C: num(r.attributes["k0C"]?.value, 0.0),
      kinf_A: num(r.attributes["kinfA"]?.value, 1.0),
      kinf_B: num(r.attributes["kinfB"]?.value, 0.0),
      kinf_C: num(r.attributes["kinfC"]?.value, 0.0),
      Fc: num(r.attributes["Fc"]?.value, 0.6),
      N: num(r.attributes["N"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.TernaryChemicalActivation.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      k0A: json.k0_A,
      k0B: json.k0_B,
      k0C: json.k0_C,
      kinfA: json.kinf_A,
      kinfB: json.kinf_B,
      kinfC: json.kinf_C,
      Fc: json.Fc,
      N: json.N,
    }),
    reactants: componentsFromJSON(json.reactants),
    products: componentsFromJSON(json.products),
  }),
};

const TERNARY_CHEMICAL_ACTIVATION_JPL19: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.TernaryChemicalActivationJPL19({
      name: r.name,
      k0_A: num(r.attributes["k0A"]?.value, 1.0),
      k0_B: num(r.attributes["k0B"]?.value, 0.0),
      k0_C: num(r.attributes["k0C"]?.value, 0.0),
      k0_D: num(r.attributes["k0D"]?.value, 298.0),
      kinf_A: num(r.attributes["kinfA"]?.value, 1.0),
      kinf_B: num(r.attributes["kinfB"]?.value, 0.0),
      kinf_C: num(r.attributes["kinfC"]?.value, 0.0),
      kinf_D: num(r.attributes["kinfD"]?.value, 298.0),
      kint_A: num(r.attributes["kintA"]?.value, 1.0),
      kint_B: num(r.attributes["kintB"]?.value, 0.0),
      kint_C: num(r.attributes["kintC"]?.value, 0.0),
      kint_D: num(r.attributes["kintD"]?.value, 298.0),
      Fc: num(r.attributes["Fc"]?.value, 0.6),
      N: num(r.attributes["N"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.TernaryChemicalActivationJPL19.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      k0A: json.k0_A,
      k0B: json.k0_B,
      k0C: json.k0_C,
      k0D: json.k0_D,
      kinfA: json.kinf_A,
      kinfB: json.kinf_B,
      kinfC: json.kinf_C,
      kinfD: json.kinf_D,
      kintA: json.kint_A,
      kintB: json.kint_B,
      kintC: json.kint_C,
      kintD: json.kint_D,
      Fc: json.Fc,
      N: json.N,
    }),
    reactants: componentsFromJSON(json.reactants),
    products: componentsFromJSON(json.products),
  }),
};

const TROE: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.Troe({
      name: r.name,
      k0_A: num(r.attributes["k0A"]?.value, 1.0),
      k0_B: num(r.attributes["k0B"]?.value, 0.0),
      k0_C: num(r.attributes["k0C"]?.value, 0.0),
      kinf_A: num(r.attributes["kinfA"]?.value, 1.0),
      kinf_B: num(r.attributes["kinfB"]?.value, 0.0),
      kinf_C: num(r.attributes["kinfC"]?.value, 0.0),
      Fc: num(r.attributes["Fc"]?.value, 0.6),
      N: num(r.attributes["N"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.Troe.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({
      k0A: json.k0_A,
      k0B: json.k0_B,
      k0C: json.k0_C,
      kinfA: json.kinf_A,
      kinfB: json.kinf_B,
      kinfC: json.kinf_C,
      Fc: json.Fc,
      N: json.N,
    }),
    reactants: componentsFromJSON(json.reactants),
    products: componentsFromJSON(json.products),
  }),
};

const TUNNELING: ReactionAdapter = {
  toMusica: (r, ctx) =>
    new reactionTypes.Tunneling({
      name: r.name,
      A: num(r.attributes["A"]?.value, 1.0),
      B: num(r.attributes["B"]?.value, 0.0),
      C: num(r.attributes["C"]?.value, 0.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    }),

  fromMusica: (json) => ({
    id: generateID(),
    name: json.name ?? "",
    description: null,
    type: reactionTypes.Tunneling.type,
    gasPhaseId: json["gas phase"] ?? undefined,
    attributes: attrsFromParams({ A: json.A, B: json.B, C: json.C }),
    reactants: componentsFromJSON(json.reactants),
    products: componentsFromJSON(json.products),
  }),
};

const USER_DEFINED: ReactionAdapter = {
  toMusica: (r, ctx) => {
    return new reactionTypes.UserDefined({
      name: r.name,
      scaling_factor: num(r.attributes["scalingFactor"]?.value, 1.0),
      gas_phase: r.gasPhaseId ? ctx.phaseName(String(r.gasPhaseId)) : undefined,
      reactants: componentsToMusica(r.reactants, ctx),
      products: componentsToMusica(r.products, ctx),
    });
  },

  fromMusica: (json) => {
    let obj = {
      id: generateID(),
      name: json.name ?? "",
      description: null,
      gasPhaseId: json["gas phase"] ?? undefined,
      type: reactionTypes.UserDefined.type,
      attributes: attrsFromParams({
        scalingFactor: json["scaling factor"],
      }),
      reactants: componentsFromJSON(json.reactants),
      products: componentsFromJSON(json.products),
    };
    return obj;
  },
};

const REACTION_ADAPTERS: Partial<Record<ReactionTypeName, ReactionAdapter>> = {
  ARRHENIUS,
  BRANCHED_NO_RO2,
  EMISSION,
  FIRST_ORDER_LOSS,
  PHOTOLYSIS,
  SURFACE,
  TAYLOR_SERIES,
  TERNARY_CHEMICAL_ACTIVATION,
  TERNARY_CHEMICAL_ACTIVATION_JPL19,
  TROE,
  TUNNELING,
  USER_DEFINED,
};

// ── species / phase mapping ──────────────────────────────────
function speciesToMusica(s: Species) {
  const params: mechanismConfiguration.SpeciesParams = {
    name: s.name,
    absolute_tolerance: s.absoluteTolerance,
    molecular_weight: s.molecularWeight,
    is_third_body: s.isThirdBody,
    constant_concentration: s.constantConcentration,
    constant_mixing_ratio: s.constantMixingRatio,
    other_properties: s.otherProperties,
  };
  return new types.Species(params);
}

function phaseToMusica(p: Phase, ctx: ExportCtx) {
  return new types.Phase({
    name: p.name,
    // musica's Phase holds PhaseSpecies objects (each serializes to
    // { name, "diffusion coefficient [m2 s-1]", "density [kg m-3]" }), not
    // bare name strings.
    species: p.speciesIds.map(
      (id) =>
        new types.PhaseSpecies({
          name: ctx.speciesName(String(id)),
          diffusion_coefficient: p.diffusionCoefficients?.[id],
          density: p.densities?.[id],
        }),
    ),
    other_properties: p.otherProperties,
  });
}

/**
 * Build the musica Mechanism for one mechanism of a family.
 * @throws if the mechanism contains a reaction type without a registry entry.
 */
/**
 * Gives the items of a family that a mechanism uses, in the order of the
 * export. The paths of the validator count the items in this order.
 */
export function mechanismItems(mech: Mechanism, family: Family) {
  // Sets keep this fast for a mechanism with many items.
  const speciesIds = new Set<string>(mech.speciesIds);
  const phaseIds = new Set<string>(mech.phaseIds);
  const reactionIds = new Set<string>(mech.reactionIds);
  return {
    species: family.species.filter((s) => speciesIds.has(s.id)),
    // A phase of the family can have species that the mechanism does not
    // include. The phase of the mechanism has only the species of the mechanism.
    phases: family.phases
      .filter((p) => phaseIds.has(p.id))
      .map((p) => ({
        ...p,
        speciesIds: p.speciesIds.filter((id) => speciesIds.has(id)),
      })),
    reactions: family.reactions.filter((r) => reactionIds.has(r.id)),
  };
}

export function toMusicaMechanism(mech: Mechanism, family: Family) {
  const speciesIdToName = new Map(
    family.species.map((s) => [String(s.id), s.name]),
  );
  const phaseIdToName = new Map(
    family.phases.map((p) => [String(p.id), p.name]),
  );
  const ctx: ExportCtx = {
    speciesName: (id) => speciesIdToName.get(id) ?? id,
    phaseName: (id) => phaseIdToName.get(id) ?? id,
  };

  const items = mechanismItems(mech, family);
  return new MusicaMechanism({
    name: mech.name,
    version: V1_VERSION,
    other_properties: mech.otherProperties,
    species: items.species.map(speciesToMusica),
    phases: items.phases.map((p) => phaseToMusica(p, ctx)),
    reactions: items.reactions.map((r) => {
      const adapter = REACTION_ADAPTERS[r.type];
      if (!adapter) {
        throw new Error(`Unsupported reaction type for export: ${r.type}`);
      }
      const musicaReaction = adapter.toMusica(r, ctx);
      // The adapters write only the fields of the reaction type. The other
      // properties are the same for every type, so they are added here.
      musicaReaction.other_properties = { ...r.otherProperties };
      return musicaReaction;
    }),
  });
}

/**
 * Serialize one mechanism of a family into a V1 mechanism-configuration object
 * (the value musica's getJSON() produces). Callers format it as JSON or YAML.
 * @throws if the mechanism contains a reaction type without a registry entry.
 */
export function serializeMechanism(mech: Mechanism, family: Family) {
  return toMusicaMechanism(mech, family).getJSON();
}

/**
 * Build a new Family from a parsed V1 object. The family has one mechanism
 * that holds all of its items. Species/phase references arrive as names on
 * the wire and are relinked to freshly generated frontend ids.
 * @throws if the object is missing the required top-level arrays.
 */
export function deserializeMechanism(parsed: Record<string, any>): Family {
  if (
    !Array.isArray(parsed?.species) ||
    !Array.isArray(parsed?.phases) ||
    !Array.isArray(parsed?.reactions)
  ) {
    throw new Error(
      "Mechanism is missing 'species', 'phases', or 'reactions' arrays",
    );
  }

  const familyId = generateID();
  const family: Family = {
    id: familyId,
    name: parsed.name ?? "New Family",
    description: "This family was automatically generated from a file",
    isPublic: false,
    owner: null,
    species: [],
    phases: [],
    reactions: [],
    mechanisms: [],
  };

  // 1. species — build, and remember name -> frontend id.
  const nameToId = new Map<string, UUID>();
  for (const s of parsed.species) {
    const id = generateID();
    nameToId.set(s.name, id);
    family.species.push(speciesFromJSON(s, id));
  }
  // A configuration with errors can use a species that it does not define.
  // The import adds a species for each of these names, so that the phases and
  // the reactions keep all their species.
  const speciesIdOf = (name: string): UUID => {
    let id = nameToId.get(name);
    if (id === undefined) {
      id = generateID();
      nameToId.set(name, id);
      family.species.push(speciesFromJSON({ name }, id));
    }
    return id;
  };

  // 2. phases — resolve member species names back to ids.
  const phaseToId = new Map<string, UUID>();
  for (const p of parsed.phases) {
    const id = generateID();
    phaseToId.set(p.name, id);
    const speciesIds: UUID[] = [];
    const diffusionCoefficients: Record<UUID, number> = {};
    const densities: Record<UUID, number> = {};
    // musica emits phase species as { name, … } objects; older v1 configs
    // used bare name strings. Accept either.
    for (const s of (p.species ?? []) as Array<
      | string
      | {
          name: string;
          "diffusion coefficient [m2 s-1]"?: unknown;
          "density [kg m-3]"?: unknown;
        }
    >) {
      const speciesId = speciesIdOf(typeof s === "string" ? s : s.name);
      speciesIds.push(speciesId);
      if (typeof s === "string") {
        continue;
      }
      const coefficient = s["diffusion coefficient [m2 s-1]"];
      if (typeof coefficient === "number") {
        diffusionCoefficients[speciesId] = coefficient;
      }
      const density = s["density [kg m-3]"];
      if (typeof density === "number") {
        densities[speciesId] = density;
      }
    }
    family.phases.push({
      id,
      name: p.name,
      description: null,
      speciesIds,
      diffusionCoefficients,
      densities,
      otherProperties: readOtherProperties(p),
    });
  }

  // 3. reactions — build via the registry, then relink component names -> ids.
  for (const r of parsed.reactions) {
    const adapter = REACTION_ADAPTERS[r.type as ReactionTypeName];
    if (!adapter) {
      console.warn(`Unsupported reaction type on import: ${r.type}`);
      continue;
    }
    let reaction: Reaction = {
      ...adapter.fromMusica(r),
      otherProperties: readOtherProperties(r),
    };
    componentNames(reaction).forEach(speciesIdOf);
    reaction = linkPhaseIds(reaction, phaseToId);
    reaction = linkComponentIds(reaction, nameToId);
    family.reactions.push(reaction);
  }

  // 4. mechanism — the file is one mechanism, so the family gets one
  // mechanism with all of the imported items and the other properties of
  // the file.
  family.mechanisms.push({
    id: generateID(),
    name: parsed.name ?? "New Mechanism",
    description: null,
    familyId,
    speciesIds: family.species.map((s) => s.id),
    reactionIds: family.reactions.map((r) => r.id),
    phaseIds: family.phases.map((p) => p.id),
    otherProperties: readOtherProperties(parsed),
  });

  return family;
}

function speciesFromJSON(s: Record<string, unknown>, id: UUID): Species {
  const species: Species = {
    absoluteTolerance: s["absolute tolerance"] as number | undefined,
    constantConcentration: s["constant concentration [mol m-3]"] as
      | number
      | undefined,
    constantMixingRatio: s["constant mixing ratio [mol mol-1]"] as
      | number
      | undefined,
    description: null,
    id,
    isThirdBody: s["is third body"] as boolean | undefined,
    molecularWeight: s["molecular weight [kg mol-1]"] as number | undefined,
    name: String(s.name),
    otherProperties: readOtherProperties(s),
  };
  return species;
}

/** The species names that linkComponentIds changes to ids. */
function componentNames(r: Reaction): Array<string> {
  if (r.type === reactionTypes.Surface.type) {
    return [
      ...(r.gasPhaseSpeciesId ? [String(r.gasPhaseSpeciesId)] : []),
      ...r.products
        .filter((c) => c.branch === "gas-phase")
        .map((c) => String(c.speciesId)),
    ];
  }
  return [...r.reactants, ...r.products].map((c) => String(c.speciesId));
}

/** fromMusica stores species *names* in component.speciesId; rewrite to ids. */
function linkComponentIds(r: Reaction, nameToId: Map<string, UUID>): Reaction {
  const toId = (speciesId: Reactant["speciesId"]) =>
    nameToId.get(String(speciesId)) ?? speciesId;
  if (r.type === reactionTypes.Surface.type) {
    return {
      ...r,
      gasPhaseSpeciesId: r.gasPhaseSpeciesId
        ? toId(r.gasPhaseSpeciesId)
        : undefined,
      products: r.products.map((c) =>
        c.branch === "gas-phase" ? { ...c, speciesId: toId(c.speciesId) } : c,
      ),
    };
  } else {
    return {
      ...r,
      reactants: r.reactants.map((c) => ({
        ...c,
        speciesId: toId(c.speciesId),
      })),
      products: r.products.map((c) => ({ ...c, speciesId: toId(c.speciesId) })),
    };
  }
}

function linkPhaseIds(r: Reaction, nameToId: Map<string, UUID>) {
  return {
    ...r,
    gasPhaseId: r.gasPhaseId
      ? (nameToId.get(String(r.gasPhaseId)) ?? r.gasPhaseId)
      : undefined,
  };
}
