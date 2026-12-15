import { serializeMechanismMusicBox } from "../../helpers/serialization";
import { ExportFormat } from "../types";

// A MusicBox configuration with the mechanism as a v1 MechConfig file.

export const musicBox: ExportFormat = {
  id: "musicbox",
  label: "MusicBox configuration",
  description:
    "A MusicBox configuration (.zip) that holds the mechanism configuration file.",
  group: "MUSICA",
  extension: "zip",
  validate: true,
  write: ({ mechanism, family }) =>
    serializeMechanismMusicBox(mechanism, family),
};
