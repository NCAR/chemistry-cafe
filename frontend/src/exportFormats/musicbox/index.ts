import { serializeMechanismMusicBox } from "../../helpers/serialization";
import { ExportFormat } from "../types";

// A MusicBox configuration with the mechanism as a v1 MechConfig file. The
// dialog can also open the mechanism in MusicBox Interactive.

export const musicBox: ExportFormat = {
  id: "musicbox",
  label: "MusicBox",
  description: "Download (.zip) or open",
  group: "Model configuration",
  extension: "zip",
  validate: true,
  opensInMusicBox: true,
  write: ({ mechanism, family }) =>
    serializeMechanismMusicBox(mechanism, family),
};
