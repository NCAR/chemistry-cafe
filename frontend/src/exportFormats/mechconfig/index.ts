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
  label: "MechConfig JSON",
  description: "A v1 MechConfig file in JSON (.json).",
  group: "Model configuration",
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
  label: "MechConfig YAML",
  description: "A v1 MechConfig file in YAML (.yml).",
  group: "Model configuration",
  extension: "yml",
  validate: true,
  write: ({ mechanism, family, metadata }) =>
    textFile(serializeMechanismYAML(mechanism, family, metadata), "text/yaml"),
};
