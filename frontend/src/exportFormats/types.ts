import type { ComponentType } from "react";
import { Family, Mechanism } from "../types/chemistryModels";
import { ExportProblem } from "./shared/problems";

// The API that each export format uses. Each format is one folder in
// src/exportFormats and gives one or more ExportFormat objects. The registry
// (registry.ts) is the only file that lists the formats. To remove a format,
// delete its folder and its line in the registry.

/** The groups of the export dialog, in the order that the dialog shows them. */
export const EXPORT_FORMAT_GROUPS = ["MUSICA", "Other formats"] as const;

export type ExportFormatGroup = (typeof EXPORT_FORMAT_GROUPS)[number];

/** The verification data that a verified version adds to its file. */
export type ExportMetadata = Record<string, unknown>;

/** The mechanism to export, with its family. */
export type ExportTarget = {
  mechanism: Mechanism;
  family: Family;
  /** The verification data of a verified version. */
  metadata?: ExportMetadata;
};

/** The properties of the preview of a format. */
export type ExportPreviewProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the download from the preview. */
  onDownloaded?: () => void;
  target: ExportTarget;
  /** The file name, without the extension. */
  fileName: string;
};

export type ExportFormat = {
  /** The ID of the format. The test IDs of the dialog use it. */
  id: string;
  /**
   * The label of the chip. Formats in one group with the same label share one
   * chip, and the dialog shows a small toggle of their file types.
   */
  label: string;
  /** The label of the format in the file type toggle, for example "JSON". */
  fileType?: string;
  description: string;
  group: ExportFormatGroup;
  /** The file name extension, without the dot. */
  extension: string;
  /** If true, the dialog checks the mechanism (MechConfig) before the download. */
  validate: boolean;
  /**
   * A dialog that shows the file before the download. If the format has one,
   * the dialog opens it in place of the download.
   */
  Preview?: ComponentType<ExportPreviewProps>;
  /** Gives the parts of the mechanism that the format cannot write. */
  check?: (target: ExportTarget) => ExportProblem[];
  /**
   * Makes the file. A format that puts more than one file in a .zip file
   * uses the base name for these files.
   */
  write: (target: ExportTarget, baseName: string) => Blob | Promise<Blob>;
};

export type { ExportProblem };
