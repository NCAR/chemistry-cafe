import {
  byGroup,
  ExportComponent,
  ExportModel,
  ExportReaction,
  formatNumber,
  property,
} from "../shared/exportModel";
import { ExportProblem, reactionProblem } from "../shared/problems";
import { FortranFunction, fortranFunctionsText } from "./fortran";
import { kppRate } from "./rates";
import { KPP_VARIANTS, KppVariant, KppVariantSettings } from "./variants";

// Writes a mechanism as the input files of the KPP preprocessor: the species
// (.spc), the equations (.eqn), the definitions (.def) and a report (.rpt).
// The rates (rates/) are Fortran expressions in molecule cm-3 units. The
// variant (variants.ts) sets what is different for WRF-Chem and BOXMOX.

export type KppResult = {
  /** The files, by name. */
  files: Record<string, string>;
  problems: ExportProblem[];
};

/** The species that the old WRF-Chem and BOXMOX files always fix. */
const FIXED_SPECIES = ["M", "H2O", "O2", "N2", "CO2"];

const KPP_NAME = /^[A-Za-z][A-Za-z0-9_]*$/;

const side = (components: ExportComponent[]) =>
  components
    .map((c) =>
      c.coefficient === 1 ? c.name : `${formatNumber(c.coefficient)} ${c.name}`,
    )
    .join(" + ");

/** The species diagnostics of WRF-Chem that a reaction makes. */
const speciesDiagnostics = (
  model: ExportModel,
  reaction: ExportReaction,
): string[] => {
  const diagnostics = property(
    model.properties,
    "wrf_chem",
    "species_diagnostics",
  );
  if (!Array.isArray(diagnostics)) return [];
  // A reactant with coefficient 2, such as 2 CH3O2, is two reactants of
  // the pair. The old Chemistry Cafe kept each one as a separate row.
  const reactants = reaction.reactants
    .filter((c) => c.name !== "M")
    .flatMap((c) =>
      Array<string>(Math.max(1, Math.floor(c.coefficient))).fill(c.name),
    );
  if (reactants.length < 2) return [];
  const members = (side: unknown): string[] => {
    const s = side as { species?: string; group?: string } | undefined;
    if (s?.species) return [s.species];
    if (s?.group) return model.speciesGroups.get(s.group) ?? [];
    return [];
  };
  return diagnostics
    .filter((d) => {
      const first = members(d?.first);
      const second = members(d?.second);
      return (
        (first.includes(reactants[0]) && second.includes(reactants[1])) ||
        (first.includes(reactants[1]) && second.includes(reactants[0]))
      );
    })
    .map((d) => String(d.name));
};

/** Writes the .def file. */
const defFile = (
  base: string,
  settings: KppVariantSettings,
  rateFunctions: FortranFunction[],
  photolysisRates: string[],
) => {
  const functions = [...rateFunctions, ...settings.functions];
  return [
    `#include ${settings.atoms}`,
    `#include ${base}.spc`,
    `#include ${base}.eqn`,
    ...settings.setup(photolysisRates),
    ...(functions.length
      ? [
          "",
          "#INLINE F90_RATES",
          "",
          fortranFunctionsText(functions),
          "#ENDINLINE",
        ]
      : []),
    "",
  ].join("\n");
};

/** Writes the KPP files of a mechanism. */
export const buildKppFiles = (
  model: ExportModel,
  variant: KppVariant,
  base: string,
): KppResult => {
  const settings = KPP_VARIANTS[variant];
  const problems: ExportProblem[] = [];
  // The Fortran functions and photolysis rates that the rates use, by name.
  const rateFunctions = new Map<string, FortranFunction>();
  const photolysisRates = new Set<string>();

  for (const s of model.species) {
    if (!KPP_NAME.test(s.name)) {
      problems.push({
        severity: "error",
        item: s.name,
        message:
          "KPP needs a species name that starts with a letter and has only letters, digits and underscores.",
      });
    }
  }
  const badNames = new Set(
    model.species.filter((s) => !KPP_NAME.test(s.name)).map((s) => s.name),
  );

  const header = [
    `// Mechanism: ${model.name}`,
    `// Family: ${model.familyName}`,
    "// Exported from Chemistry Cafe. The rates use molecule cm-3 units.",
    "",
    "#EQUATIONS",
  ];
  const lines: string[] = [];
  const diagnosticNames = new Set<string>();
  let group: string | null | undefined;
  for (const reaction of [...model.reactions].sort(byGroup)) {
    const groupName = reaction.group?.name ?? null;
    if (groupName !== group) {
      lines.push("//", `// ${groupName ?? "No group"}`, "//");
      group = groupName;
    }
    const tag = `{${reaction.index}:${reaction.name || `R${reaction.index}`}}`;
    const used = [...reaction.reactants, ...reaction.products];
    const badName = used.find((c) => badNames.has(c.name));
    const result = badName
      ? { problem: `The species name "${badName.name}" is not valid in KPP.` }
      : reaction.reactants.length === 0
        ? { problem: "KPP needs at least one reactant." }
        : kppRate(reaction, settings.rates);
    if ("rate" in result) {
      result.functions?.forEach((f) => rateFunctions.set(f.name, f));
      result.photolysisRates?.forEach((p) => photolysisRates.add(p));
    }
    const diagnostics = settings.speciesDiagnostics
      ? speciesDiagnostics(model, reaction)
      : [];
    diagnostics.forEach((d) => diagnosticNames.add(d));
    const reactants =
      side(reaction.reactants) +
      (reaction.type === "PHOTOLYSIS" ? " + hv" : "");
    // KPP needs a product. The old Chemistry Cafe wrote M for no products.
    const products =
      [...diagnostics, side(reaction.products)].filter(Boolean).join(" + ") ||
      "M";
    const equation = `${tag.padEnd(10)} ${reactants} = ${products}`;
    if ("problem" in result) {
      problems.push(reactionProblem(reaction, result.problem));
      lines.push(`// Left out: ${result.problem}`, `// ${equation}`);
    } else {
      lines.push(`${equation.padEnd(80)} : ${result.rate} ;`);
    }
  }

  // The species that appear only as products, for the report.
  const reactants = new Set(
    model.reactions.flatMap((r) => r.reactants.map((c) => c.name)),
  );
  const productsOnly = [
    ...new Set(model.reactions.flatMap((r) => r.products.map((c) => c.name))),
  ].filter((n) => !reactants.has(n));

  const variable = model.species
    .map((s) => s.name)
    .filter((n) => !FIXED_SPECIES.includes(n) && !badNames.has(n));
  const spc = [
    "#DEFVAR",
    ...[...variable, ...diagnosticNames].map((n) => ` ${n} = IGNORE ;`),
    "#DEFFIX",
    " M = IGNORE ; {air density}",
    " H2O = IGNORE ; {water}",
    " O2 = IGNORE ;",
    " N2 = IGNORE ;",
    " CO2 = IGNORE ;",
    "",
  ].join("\n");

  const report = [
    `Report of the ${model.name} mechanism`,
    "",
    "Species that appear only as products",
    ...productsOnly.map((n) => ` ${n}`),
    "",
    "Items that the files leave out",
    ...(problems.length
      ? problems.map((p) => ` ${p.item}: ${p.message}`)
      : [" None"]),
    ...(photolysisRates.size
      ? [
          "",
          "Photolysis rates that the .def file declares. Set them before each time step.",
          ...[...photolysisRates].map((p) => ` j(Pj_${p})`),
        ]
      : []),
    "",
  ].join("\n");

  const files: Record<string, string> = {
    [`${base}.def`]: defFile(
      base,
      settings,
      [...rateFunctions.values()],
      [...photolysisRates],
    ),
    [`${base}.spc`]: spc,
    [`${base}.eqn`]: [...header, ...lines, ""].join("\n"),
    [`${base}.rpt`]: report,
  };
  Object.assign(files, settings.extraFiles?.(model, base));
  return { files, problems };
};
