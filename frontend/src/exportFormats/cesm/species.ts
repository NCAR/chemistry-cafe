import { ExportModel, ExportSpecies, property } from "../shared/exportModel";

// The species sections of the CAM chemistry preprocessor input, as the old
// Chemistry Cafe wrote them. The settings come from the cam_chem properties:
//   mechanism  fixed, not_transported, externals, rdiags, species_diagnostics
//   species    solve, source, wet_dep, dry_dep, externals
// M and H2O are not in the lists: M is always fixed, and H2O is always the
// last solution species.

export type CesmSpecies = {
  /** The Solution section: the lines " NAME" or " NAME -> FORMULA". */
  solution: string[];
  fixed: string[];
  notTransported: string[];
  explicit: string[];
  implicit: string[];
  /** The rows of the .species file. */
  report: string[];
};

/** The reaction diagnostics of the mechanism (cam_chem.rdiags). */
export type ReactionDiagnostic = { name: string; formula?: string };

const stringList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];

export const mechanismRdiags = (model: ExportModel): ReactionDiagnostic[] => {
  const value = property(model.properties, "cam_chem", "rdiags");
  if (!Array.isArray(value)) return [];
  return value
    .filter((d) => typeof d?.name === "string")
    .map((d) => ({
      name: d.name,
      formula: typeof d.formula === "string" ? d.formula : undefined,
    }));
};

/** Gives the reaction diagnostics of a reaction, with their coefficients. */
export const reactionRdiags = (properties: Record<string, unknown>) => {
  const value = property(properties, "cam_chem", "rdiags");
  if (!Array.isArray(value)) return [];
  return value
    .filter((d) => typeof d?.name === "string")
    .map((d) => ({
      name: String(d.name),
      coefficient: typeof d.coefficient === "number" ? d.coefficient : 1,
      formula: typeof d.formula === "string" ? d.formula : undefined,
    }));
};

/**
 * Sorts names as the old database did: the case of the letters and the
 * punctuation are ignored, so CO2 comes before CO_25.
 */
export const byName = (a: string, b: string) =>
  a.localeCompare(b, "en", { sensitivity: "base", ignorePunctuation: true }) ||
  a.localeCompare(b);

const solutionLine = (name: string, formula?: string) =>
  formula ? ` ${name} -> ${formula}` : ` ${name}`;

const flag = (value: unknown) =>
  value === undefined || value === null || Number(value) === 0 ? "N" : "Y";

/** Gives the species sections of a mechanism. */
export const cesmSpecies = (model: ExportModel): CesmSpecies => {
  const camChem = (s: ExportSpecies, key: string) =>
    property(s.properties, "cam_chem", key);
  const fixed = stringList(property(model.properties, "cam_chem", "fixed"));
  const notTransported = new Set(
    stringList(property(model.properties, "cam_chem", "not_transported")),
  );
  const externals = new Set(
    stringList(property(model.properties, "cam_chem", "externals")),
  );
  const byNameMap = new Map(
    [...model.familySpecies, ...model.species].map((s) => [s.name, s]),
  );
  const skip = (name: string) => name === "M" || name === "H2O";

  // The old file has the reactants of the reactions, and the species of the
  // externals (species sets) of the mechanism. A species that is only a
  // product is not in the file, and the report lists it.
  const reactants = new Set(
    model.reactions
      .flatMap((r) => r.reactants.map((c) => c.name))
      .filter((n) => !skip(n) && !fixed.includes(n)),
  );
  const fromExternals = model.familySpecies
    .filter((s) =>
      stringList(camChem(s, "externals")).some((e) => externals.has(e)),
    )
    .map((s) => s.name)
    .filter((n) => !skip(n));

  const transported = [
    ...new Set([
      ...[...reactants].filter((n) => !notTransported.has(n)),
      ...fromExternals.filter((n) => !notTransported.has(n)),
    ]),
  ].sort(byName);
  const nonTransported = [
    ...new Set([
      ...[...reactants].filter((n) => notTransported.has(n)),
      ...fromExternals.filter((n) => notTransported.has(n)),
    ]),
  ].sort(byName);

  // A diagnostic that is also a species of the file is written one time, as
  // the species.
  const isSpecies = new Set([...transported, ...nonTransported]);
  // The reaction diagnostics of the reactions of the mechanism. As in the old
  // Chemistry Cafe, the Solution list has each one, but a reaction has one
  // as a product only if the mechanism lists it (cam_chem.rdiags).
  const rdiagFormulas = new Map<string, string | undefined>();
  model.reactions.forEach((r) =>
    reactionRdiags(r.properties).forEach((d) => {
      if (!rdiagFormulas.get(d.name)) rdiagFormulas.set(d.name, d.formula);
    }),
  );
  mechanismRdiags(model).forEach((d) => {
    if (d.formula && rdiagFormulas.has(d.name)) {
      rdiagFormulas.set(d.name, d.formula);
    }
  });
  const rdiags = [...rdiagFormulas.keys()].filter((n) => !isSpecies.has(n));
  // All species diagnostics of the mechanism, in their order.
  const sdiagList = property(
    model.properties,
    "cam_chem",
    "species_diagnostics",
  );
  const sdiags = (Array.isArray(sdiagList) ? sdiagList : [])
    .map((d) => (typeof d?.name === "string" ? d.name : null))
    .filter((n): n is string => n !== null && !isSpecies.has(n));

  const solution: string[] = [];
  const explicit: string[] = [];
  const implicit: string[] = [];
  const report: string[] = [];
  const addSpecies = (name: string) => {
    const s = byNameMap.get(name);
    const solve = s ? camChem(s, "solve") : undefined;
    solution.push(solutionLine(name, s?.formula));
    if (solve === "explicit") explicit.push(` ${name}`);
    if (solve === "implicit") implicit.push(` ${name}`);
    report.push(
      [
        name,
        s?.formula ?? "",
        s?.description ?? "",
        String((s && camChem(s, "source")) ?? ""),
        String(solve ?? ""),
        flag(s && camChem(s, "wet_dep")),
        flag(s && camChem(s, "dry_dep")),
      ].join(";"),
    );
  };

  transported.forEach(addSpecies);
  for (const name of rdiags) {
    const formula = rdiagFormulas.get(name);
    solution.push(solutionLine(name, formula));
    explicit.push(` ${name}`);
    report.push(`${name};${formula ?? ""};Diagnostic;None;Explicit;N;N`);
  }
  for (const name of sdiags) {
    solution.push(` ${name}`);
    explicit.push(` ${name}`);
    report.push(`${name};;Diagnostic;None;Explicit;N;N`);
  }
  nonTransported.forEach(addSpecies);
  solution.push(" H2O");
  implicit.push(" H2O");

  return {
    solution,
    fixed: ["M", ...fixed],
    notTransported: nonTransported,
    explicit,
    implicit,
    report: report.sort(),
  };
};
