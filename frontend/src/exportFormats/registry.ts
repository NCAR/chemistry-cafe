import { cesm } from "./cesm";
import { boxmox, kpp, wrfChem } from "./kpp";
import { latexTable } from "./latex";
import { mechConfigJson, mechConfigYaml } from "./mechconfig";
import { musicBox } from "./musicbox";
import { ExportFormat } from "./types";

// The formats of the export dialog, in the order that the dialog shows them
// in each group. This is the only file that lists the formats.

export const EXPORT_FORMATS: ExportFormat[] = [
  mechConfigJson,
  mechConfigYaml,
  musicBox,
  kpp,
  wrfChem,
  boxmox,
  cesm,
  latexTable,
];

/** Gives the format with the ID. */
export const getExportFormat = (id: string): ExportFormat => {
  const format = EXPORT_FORMATS.find((f) => f.id === id);
  if (!format) {
    throw new Error(`There is no export format with the ID "${id}".`);
  }
  return format;
};

/** Gives the file name for a download, from the base name and the format. */
export const exportFileName = (baseName: string, format: ExportFormat) =>
  `${baseName}.${format.extension}`;
