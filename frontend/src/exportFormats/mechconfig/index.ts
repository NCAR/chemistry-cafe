import {
  serializeMechanismJSON,
  serializeMechanismYAML,
} from "../../helpers/serialization";
import { textFile } from "../shared/files";
import { ExportFormat } from "../types";

// The MechConfig v1 files of MUSICA. Only these files keep the verification
// data of a verified version.

export const mechConfigJson: ExportFormat = {
  id: "json",
  label: "Mechanism configuration",
  fileType: "JSON",
  description: "The mechanism as a MUSICA mechanism configuration file (v1).",
  group: "MUSICA",
  extension: "json",
  validate: true,
  write: ({ mechanism, family, metadata }) =>
    textFile(
      serializeMechanismJSON(mechanism, family, metadata),
      "application/json",
    ),
};

export const mechConfigYaml: ExportFormat = {
  id: "yaml",
  label: "Mechanism configuration",
  fileType: "YAML",
  description: "The mechanism as a MUSICA mechanism configuration file (v1).",
  group: "MUSICA",
  extension: "yml",
  validate: true,
  write: ({ mechanism, family, metadata }) =>
    textFile(serializeMechanismYAML(mechanism, family, metadata), "text/yaml"),
};
