import { serializeMechanismMusicBox } from "../../helpers/serialization";
import { textFile } from "../shared/files";
import { ExportFormat } from "../types";

// A MusicBox configuration with the mechanism as a v1 MechConfig file.

export const musicBox: ExportFormat = {
  id: "musicbox",
  label: "MusicBox configuration",
  description:
    "A MusicBox configuration (.json) with the mechanism, the box model options and the initial conditions.",
  group: "MUSICA",
  // The second extension keeps the name different from the mechanism file.
  extension: "musicbox.json",
  validate: true,
  write: ({ mechanism, family }) =>
    textFile(serializeMechanismMusicBox(mechanism, family), "application/json"),
};
