import { buildExportModel } from "../shared/exportModel";
import { zipFiles } from "../shared/files";
import { ExportFormat, ExportTarget } from "../types";
import { KppVariant } from "./variants";
import { buildKppFiles } from "./writer";

// The KPP, WRF-Chem and BOXMOX formats. Each one downloads its KPP files in
// a .zip file. The writer leaves out what the preprocessor cannot express,
// and check() lists it.

const build = (target: ExportTarget, variant: KppVariant, base: string) =>
  buildKppFiles(
    buildExportModel(target.mechanism, target.family),
    variant,
    base,
  );

const kppFormat = (
  id: KppVariant,
  label: string,
  description: string,
): ExportFormat => ({
  id,
  label,
  description,
  group: "Other formats",
  extension: "zip",
  validate: false,
  check: (target) => build(target, id, "mechanism").problems,
  write: (target, baseName) => zipFiles(build(target, id, baseName).files),
});

export const kpp = kppFormat(
  "kpp",
  "KPP",
  "The KPP input files (.eqn, .spc and .def) in a .zip file.",
);
export const wrfChem = kppFormat(
  "wrf",
  "WRF-Chem",
  "The KPP input files for WRF-Chem in a .zip file.",
);
export const boxmox = kppFormat(
  "boxmox",
  "BOXMOX",
  "The KPP input files for BOXMOX in a .zip file.",
);
