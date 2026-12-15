import { Family } from "../types/chemistryModels";
import { ImportConflictMode } from "./mechanismImport";

// An import from the Browse page into a family that already exists. The Browse
// page opens the family in the editor. The editor then adds the mechanism as
// an unsaved change. The import stays in memory while the editor loads, so a
// large file does not need room in the browser storage. A page reload clears
// it.

export type PendingImport = {
  familyId: string;
  imported: Family;
  mode: ImportConflictMode;
};

let pending: PendingImport | null = null;

/** Keeps an import for the editor of the family. */
export const savePendingImport = (value: PendingImport) => {
  pending = value;
};

/**
 * Gives the import for the family, or null. The editor calls this when it
 * loads a family. The import is removed, also when it is for another family,
 * so an old import cannot go into a family later.
 */
export const takePendingImport = (familyId: string): PendingImport | null => {
  const value = pending;
  pending = null;
  return value?.familyId === familyId ? value : null;
};
