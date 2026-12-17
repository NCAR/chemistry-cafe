import {
  Family,
  Phase,
  Product,
  Reactant,
  Reaction,
  ReactionAttribute,
  reactionAttributeOptions,
  ReactionTypeName,
  Species,
} from "../types/chemistryModels";
import { generateID } from "./localFamilies";
import { defaultPhaseOf } from "./phaseDefaults";
import {
  fromDisplayValue,
  genericRateUnitExponent,
  parameterOrder,
  rateUnitParameters,
  RateUnits,
  RateUnitsByType,
  rateUnitsFor,
  roundDisplayValue,
  toDisplayValue,
} from "./rateUnits";

// The CSV of the reactions of a family. Each reaction is one row. The
// parameters of all reaction types have one column each, and a row fills only
// the columns of its type. A header gives the unit of its column
// after a dot, as in the configuration files of MusicBox, for example "C.K".
// A rate constant has a unit that depends on the number
// of reactants n, so its header gives the formula, in the display units of the
// user. The import reads the units from the header, so it does not depend on
// the settings of the user who imports the file.

/** A parameter column of the reaction CSV. */
export type ReactionCsvColumn = {
  /** The header, without the unit */
  label: string;
  /** The key of the attribute in Reaction.attributes */
  key: string;
  /** The reaction types that use the column */
  types: Array<ReactionTypeName>;
  /** The fixed unit. A rate constant has none, see rateOffset. */
  unit?: string;
  /** True for a list of numbers, written with spaces between them */
  list?: boolean;
};

const ARRHENIUS_LIKE: Array<ReactionTypeName> = ["ARRHENIUS", "TAYLOR_SERIES"];
const FALLOFF: Array<ReactionTypeName> = [
  "TROE",
  "TERNARY_CHEMICAL_ACTIVATION",
  "TERNARY_CHEMICAL_ACTIVATION_JPL19",
];
const JPL19: Array<ReactionTypeName> = ["TERNARY_CHEMICAL_ACTIVATION_JPL19"];

export const reactionCsvColumns: Array<ReactionCsvColumn> = [
  { label: "A", key: "A", types: [...ARRHENIUS_LIKE, "TUNNELING"] },
  { label: "B", key: "B", types: ARRHENIUS_LIKE },
  { label: "Ea", key: "Ea", types: ARRHENIUS_LIKE, unit: "J" },
  { label: "C", key: "C", types: ARRHENIUS_LIKE, unit: "K" },
  { label: "D", key: "D", types: ARRHENIUS_LIKE, unit: "K" },
  { label: "E", key: "E", types: ARRHENIUS_LIKE, unit: "Pa-1" },
  {
    label: "taylorCoefficients",
    key: "taylorCoefficients",
    types: ["TAYLOR_SERIES"],
    list: true,
  },
  // Tunneling uses B and C with other units than Arrhenius.
  { label: "tunneling B", key: "B", types: ["TUNNELING"], unit: "K" },
  { label: "tunneling C", key: "C", types: ["TUNNELING"], unit: "K3" },
  // The rate constants of Troe and ternary chemical activation have different
  // orders (see rateUnitParameters), so they have their own columns.
  { label: "troe k0A", key: "k0A", types: ["TROE"] },
  { label: "troe kinfA", key: "kinfA", types: ["TROE"] },
  {
    label: "ternary k0A",
    key: "k0A",
    types: ["TERNARY_CHEMICAL_ACTIVATION"],
  },
  {
    label: "ternary kinfA",
    key: "kinfA",
    types: ["TERNARY_CHEMICAL_ACTIVATION"],
  },
  { label: "jpl19 k0A", key: "k0A", types: JPL19 },
  { label: "jpl19 kinfA", key: "kinfA", types: JPL19 },
  { label: "jpl19 kintA", key: "kintA", types: JPL19 },
  { label: "k0B", key: "k0B", types: FALLOFF },
  { label: "k0C", key: "k0C", types: FALLOFF, unit: "K" },
  { label: "kinfB", key: "kinfB", types: FALLOFF },
  { label: "kinfC", key: "kinfC", types: FALLOFF, unit: "K" },
  { label: "Fc", key: "Fc", types: FALLOFF },
  { label: "N", key: "N", types: FALLOFF },
  { label: "k0D", key: "k0D", types: JPL19, unit: "K" },
  { label: "kinfD", key: "kinfD", types: JPL19, unit: "K" },
  { label: "kintB", key: "kintB", types: JPL19 },
  { label: "kintC", key: "kintC", types: JPL19, unit: "K" },
  { label: "kintD", key: "kintD", types: JPL19, unit: "K" },
  { label: "X", key: "X", types: ["BRANCHED_NO_RO2"] },
  { label: "Y", key: "Y", types: ["BRANCHED_NO_RO2"], unit: "K" },
  { label: "a0", key: "a0", types: ["BRANCHED_NO_RO2"] },
  { label: "n", key: "n", types: ["BRANCHED_NO_RO2"] },
  {
    label: "scalingFactor",
    key: "scalingFactor",
    types: ["EMISSION", "FIRST_ORDER_LOSS", "PHOTOLYSIS", "USER_DEFINED"],
  },
  {
    label: "reactionProbability",
    key: "reactionProbability",
    types: ["SURFACE"],
  },
];

/** The columns before the parameters. */
export const reactionCsvBaseColumns = [
  "name",
  "description",
  "type",
  "gasPhase",
  "gasPhaseSpecies",
  "equation",
  "otherProperties",
] as const;

/**
 * Gives the offset of the order of a rate constant column (see
 * rateUnitParameters), or undefined when the column is not a rate constant.
 */
const rateOffset = (column: ReactionCsvColumn): number | undefined => {
  const parameters = rateUnitParameters as Partial<
    Record<ReactionTypeName, Record<string, number>>
  >;
  return parameters[column.types[0]]?.[column.key];
};

/**
 * Gives the units of a rate constant column. When the types of the column
 * have different display units, the column uses SI, so that one header is
 * true for all rows.
 */
const columnRateUnits = (
  column: ReactionCsvColumn,
  rateUnits: RateUnitsByType,
): RateUnits => {
  const units = new Set(column.types.map((t) => rateUnitsFor(rateUnits, t)));
  return units.size === 1 ? [...units][0] : "SI";
};

/** Gives the header of a parameter column, with its unit. */
export function reactionCsvHeader(
  column: ReactionCsvColumn,
  rateUnits: RateUnitsByType,
): string {
  const offset = rateOffset(column);
  if (offset !== undefined) {
    const volume =
      columnRateUnits(column, rateUnits) === "Molecule"
        ? "cm3 molecule-1"
        : "m3 mol-1";
    return `${column.label}.(${volume})^(${genericRateUnitExponent(offset)}) s-1`;
  }
  return column.unit ? `${column.label}.${column.unit}` : column.label;
}

/** Writes "2 NO + O3 -> NO2". A product of a branch has ".(branch)". */
function equationText(reaction: Reaction, names: Map<string, string>): string {
  const term = (coefficient: number, speciesId: string) =>
    `${coefficient === 1 ? "" : `${coefficient} `}${names.get(speciesId) ?? ""}`;
  const reactants = reaction.reactants
    .map((r) => term(r.coefficient, r.speciesId))
    .join(" + ");
  const products = reaction.products
    .map(
      (p) =>
        `${term(p.coefficient, p.speciesId)}${p.branch ? `.(${p.branch})` : ""}`,
    )
    .join(" + ");
  return `${reactants} -> ${products}`;
}

/**
 * Gives the rows of the reaction CSV of a family, with the header first. The
 * rate constants are in the display units of the user.
 */
export function reactionsToCsvRows(
  family: Family,
  rateUnits: RateUnitsByType,
): Array<Array<string>> {
  const speciesNames = new Map(family.species.map((s) => [s.id, s.name]));
  const phaseNames = new Map(family.phases.map((p) => [p.id, p.name]));
  const header = [
    ...reactionCsvBaseColumns,
    ...reactionCsvColumns.map((c) => reactionCsvHeader(c, rateUnits)),
  ];

  const rows = family.reactions.map((reaction) => {
    const base = [
      reaction.name ?? "",
      reaction.description ?? "",
      reaction.type,
      (reaction.gasPhaseId && phaseNames.get(reaction.gasPhaseId)) || "",
      (reaction.gasPhaseSpeciesId &&
        speciesNames.get(reaction.gasPhaseSpeciesId)) ||
        "",
      equationText(reaction, speciesNames),
      reaction.otherProperties && Object.keys(reaction.otherProperties).length
        ? JSON.stringify(reaction.otherProperties)
        : "",
    ];
    // A reaction stores Ea or C. When it stores both, Ea wins, as in the
    // app (see activationValues).
    const hasEa = typeof reaction.attributes["Ea"]?.value === "number";
    const parameters = reactionCsvColumns.map((column) => {
      if (!column.types.includes(reaction.type)) return "";
      if (column.label === "C" && hasEa) return "";
      const value = reaction.attributes[column.key]?.value;
      if (Array.isArray(value)) return value.join(" ");
      if (typeof value !== "number")
        return value === undefined ? "" : `${value}`;
      if (rateOffset(column) === undefined) return `${value}`;
      const order = parameterOrder(
        reaction.type,
        column.key,
        reaction.reactants,
      );
      return `${roundDisplayValue(
        toDisplayValue(value, columnRateUnits(column, rateUnits), order),
      )}`;
    });
    return [...base, ...parameters];
  });

  return [header, ...rows];
}

/** Splits "C.K" into the label "C" and the unit "K". */
function splitHeader(header: string): { label: string; unit?: string } {
  const text = header.trim();
  const dot = text.indexOf(".");
  return dot < 0
    ? { label: text }
    : { label: text.slice(0, dot), unit: text.slice(dot + 1) };
}

/** Reads one term of an equation, for example "2 NO2" or "OH.(branch)". */
function parseTerm(term: string): {
  coefficient: number;
  name: string;
  branch?: string;
} {
  const match = term
    .trim()
    .match(/^(?:(\d+(?:\.\d+)?|\.\d+)\s+)?(.+?)(?:\.\(([^)]*)\))?$/);
  if (!match) throw new Error(`"${term}" is not a species term`);
  return {
    coefficient: match[1] === undefined ? 1 : Number(match[1]),
    name: match[2].trim(),
    branch: match[3] || undefined,
  };
}

const reactionTypeNames = Object.keys(reactionAttributeOptions).filter(
  (type) => type !== "NONE",
) as Array<ReactionTypeName>;

/**
 * Reads the reaction CSV into a family. A row updates the reaction with the
 * same name. A row without a name, or with a new name, adds a reaction. A
 * species or a phase that the family does not have is added.
 * @throws Error that names the row and the column of the first problem.
 */
export function parseReactionCsv(
  rows: Array<Array<string>>,
  family: Family,
): Family {
  const [header, ...data] = rows;
  if (!header) throw new Error("The file is empty.");

  // Match the header to the base columns and the parameter columns.
  type Target =
    | { base: (typeof reactionCsvBaseColumns)[number] }
    | { column: ReactionCsvColumn; units: RateUnits };
  const seen = new Set<string>();
  const targets: Array<Target> = header.map((cell) => {
    const { label, unit } = splitHeader(cell);
    if (seen.has(label)) throw new Error(`The column "${label}" is repeated.`);
    seen.add(label);
    const base = reactionCsvBaseColumns.find((b) => b === label);
    if (base) return { base };
    const column = reactionCsvColumns.find((c) => c.label === label);
    if (!column) throw new Error(`The column "${label}" is not known.`);
    return {
      column,
      units:
        unit !== undefined && unit.includes("molecule") ? "Molecule" : "SI",
    };
  });
  for (const required of ["type", "equation"]) {
    if (!seen.has(required)) {
      throw new Error(`The column "${required}" is missing.`);
    }
  }

  const species = [...family.species];
  const phases = [...family.phases];
  const reactions = [...family.reactions];
  const speciesByName = new Map(species.map((s) => [s.name, s]));
  const phaseByName = new Map(phases.map((p) => [p.name, p]));

  const speciesFor = (name: string): Species => {
    let found = speciesByName.get(name);
    if (!found) {
      found = { id: generateID(), name, description: "" };
      species.push(found);
      speciesByName.set(name, found);
    }
    return found;
  };
  const phaseFor = (name: string): Phase => {
    let found = phaseByName.get(name);
    if (!found) {
      found = { id: generateID(), name, description: "", speciesIds: [] };
      phases.push(found);
      phaseByName.set(name, found);
    }
    return found;
  };

  // A name can be in the file only one time.
  const namesInFile = new Set<string>();
  data.forEach((row, rowIndex) => {
    const where = `Row ${rowIndex + 2}`;
    if (row.length !== header.length) {
      throw new Error(
        `${where} has ${row.length} cells, but the header has ${header.length}.`,
      );
    }
    const base: Partial<
      Record<(typeof reactionCsvBaseColumns)[number], string>
    > = {};
    targets.forEach((target, i) => {
      if ("base" in target) base[target.base] = row[i];
    });

    const rowName = base.name?.trim() ?? "";
    if (rowName) {
      if (namesInFile.has(rowName)) {
        throw new Error(`${where}: the name "${rowName}" is repeated.`);
      }
      namesInFile.add(rowName);
    }

    const type = base.type?.trim() as ReactionTypeName;
    if (!reactionTypeNames.includes(type)) {
      throw new Error(`${where}: "${base.type}" is not a reaction type.`);
    }

    // The equation
    const [left, right] = (base.equation ?? "").split("->");
    if (right === undefined) {
      throw new Error(`${where}: the equation must have "->".`);
    }
    const terms = (side: string) =>
      side.trim() === ""
        ? []
        : side.split(" + ").map((t) => {
            try {
              return parseTerm(t);
            } catch (error) {
              throw new Error(`${where}: ${(error as Error).message}.`);
            }
          });
    const reactants: Array<Reactant> = terms(left).map((t) => ({
      speciesId: speciesFor(t.name).id,
      coefficient: t.coefficient,
    }));
    const products: Array<Product> = terms(right).map((t) => ({
      speciesId: speciesFor(t.name).id,
      coefficient: t.coefficient,
      ...(t.branch ? { branch: t.branch } : {}),
    }));

    // The parameters
    const attributes: Record<string, ReactionAttribute> = {};
    targets.forEach((target, i) => {
      if (!("column" in target) || row[i].trim() === "") return;
      const { column, units } = target;
      const cell = `${where}, column "${column.label}"`;
      if (!column.types.includes(type)) {
        throw new Error(`${cell}: the column is not for ${type} reactions.`);
      }
      const numbers = (column.list ? row[i].trim().split(/\s+/) : [row[i]]).map(
        (text) => {
          const value = Number(text);
          if (text.trim() === "" || !Number.isFinite(value)) {
            throw new Error(`${cell}: "${text}" is not a number.`);
          }
          return value;
        },
      );
      const value = column.list
        ? numbers
        : rateOffset(column) === undefined
          ? numbers[0]
          : fromDisplayValue(
              numbers[0],
              units,
              parameterOrder(type, column.key, reactants),
            );
      attributes[column.key] = {
        ...reactionAttributeOptions[type][column.key],
        value,
      };
    });
    if ("Ea" in attributes && "C" in attributes) {
      throw new Error(`${where}: give Ea or C, not both.`);
    }

    let otherProperties: Record<string, unknown> | undefined;
    if (base.otherProperties?.trim()) {
      try {
        otherProperties = JSON.parse(base.otherProperties);
      } catch {
        throw new Error(`${where}: otherProperties is not valid JSON.`);
      }
    }

    // The gas phase gets the species of the reaction. A row with no phase
    // goes into the default phase of the family.
    const gasPhaseSpecies = base.gasPhaseSpecies?.trim()
      ? speciesFor(base.gasPhaseSpecies.trim())
      : undefined;
    let gasPhaseId: Phase["id"] | undefined;
    const phase = base.gasPhase?.trim()
      ? phaseFor(base.gasPhase.trim())
      : defaultPhaseOf({ phases });
    if (phase) {
      const ids = new Set(phase.speciesIds);
      [...reactants, ...products].forEach((r) => ids.add(r.speciesId));
      if (gasPhaseSpecies) ids.add(gasPhaseSpecies.id);
      const updated = { ...phase, speciesIds: [...ids] };
      phases[phases.indexOf(phase)] = updated;
      phaseByName.set(updated.name, updated);
      gasPhaseId = updated.id;
    }

    const fields = {
      name: rowName,
      description: base.description ?? "",
      type,
      reactants,
      products,
      attributes,
      gasPhaseId,
      gasPhaseSpeciesId: gasPhaseSpecies?.id,
      ...(otherProperties ? { otherProperties } : {}),
    };
    const existing = rowName
      ? reactions.findIndex((r) => r.name === rowName)
      : -1;
    if (existing >= 0) {
      reactions[existing] = { ...reactions[existing], ...fields };
    } else {
      reactions.push({ id: generateID(), ...fields } as Reaction);
    }
  });

  return { ...family, species, phases, reactions };
}
