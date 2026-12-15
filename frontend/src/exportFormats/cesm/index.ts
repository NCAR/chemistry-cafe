import { buildExportModel } from "../shared/exportModel";
import { zipFiles } from "../shared/files";
import { ExportFormat, ExportTarget } from "../types";
import { buildCesmFiles } from "./writer";

// The CESM format. It downloads the input of the CAM chemistry preprocessor
// in a .zip file. The writer leaves out what CAM cannot express, and check()
// lists it.

const build = (target: ExportTarget, base: string) =>
  buildCesmFiles(buildExportModel(target.mechanism, target.family), base);

export const cesm: ExportFormat = {
  id: "cesm",
  label: "CESM (CAM-chem)",
  description:
    "The input files of the CAM-chem chemistry preprocessor in a .zip file.",
  group: "Other formats",
  extension: "zip",
  validate: false,
  check: (target) => build(target, "mechanism").problems,
  write: (target, baseName) => zipFiles(build(target, baseName).files),
};
