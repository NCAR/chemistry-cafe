import { Family, Mechanism } from "../types/chemistryModels";

// The API that each export format uses. Each format is one folder in
// src/exportFormats and gives one or more ExportFormat objects. The registry
// (registry.ts) is the only file that lists the formats. To remove a format,
// delete its folder and its line in the registry.

/** The groups of the export dialog, in the order that the dialog shows them. */
export const EXPORT_FORMAT_GROUPS = ["Model configuration"] as const;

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

export type ExportFormat = {
  /** The ID of the format. The test IDs of the dialog use it. */
  id: string;
  label: string;
  description: string;
  group: ExportFormatGroup;
  /** The file name extension, without the dot. */
  extension: string;
  /** If true, the dialog checks the mechanism (MechConfig) before the download. */
  validate: boolean;
  /** If true, the dialog can also open the mechanism in MusicBox Interactive. */
  opensInMusicBox?: boolean;
  /**
   * Makes the file. Only some formats keep the metadata. A format that puts
   * more than one file in a .zip file uses the base name for these files.
   */
  write: (target: ExportTarget, baseName: string) => Blob | Promise<Blob>;
};
