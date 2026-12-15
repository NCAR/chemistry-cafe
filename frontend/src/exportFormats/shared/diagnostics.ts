import { ExportModel, ExportReaction, property } from "./exportModel";

// A species diagnostic is a counter species that a model adds as a product
// to each reaction between two species (or species groups). WRF-Chem
// (wrf_chem.species_diagnostics) and CESM (cam_chem.species_diagnostics)
// use the same form:
// { name, first: { species | group }, second: { species | group } }.

/** The model whose species diagnostics a format uses. */
export type DiagnosticModel = "wrf_chem" | "cam_chem";

/** Gives the names of the species diagnostics that a reaction makes. */
export const speciesDiagnostics = (
  model: ExportModel,
  reaction: ExportReaction,
  key: DiagnosticModel,
): string[] => {
  const diagnostics = property(model.properties, key, "species_diagnostics");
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
