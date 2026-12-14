import { property } from "../../shared/exportModel";
import { fortranReal } from "../fortran";
import { scaled } from "./scaling";
import { RateWriter } from "./types";

// Photolysis rates are j(Pj_name). The model that runs the mechanism sets j.
// WRF-Chem and BOXMOX need the WRF-Chem photolysis rate of the reaction
// (wrf_chem.photo_rate). Plain KPP makes a name, and the .def file declares
// j and the names.

// The old Chemistry Cafe used this name for a reaction without a WRF-Chem
// photolysis rate.
const NO_WRF_RATE = "no wrf rate";

export const photolysisRate: RateWriter = (reaction, options) => {
  const photoRate = property(reaction.properties, "wrf_chem", "photo_rate");
  const coefficient = property(
    reaction.properties,
    "wrf_chem",
    "photo_rate_coefficient",
  );
  if (
    typeof photoRate === "string" &&
    photoRate.trim() &&
    photoRate.trim().toLowerCase() !== NO_WRF_RATE
  ) {
    // The coefficient goes with the WRF-Chem rate. The scaling factor of the
    // reaction goes with its MUSICA rate, so it is not used here.
    const factor = typeof coefficient === "number" ? coefficient : 1;
    const rate = `j(Pj_${photoRate.trim()})`;
    return { rate: factor === 1 ? rate : `${fortranReal(factor)} * ${rate}` };
  }
  if (options.wrfPhotolysis) {
    return {
      problem:
        "The reaction has no WRF-Chem photolysis rate (wrf_chem.photo_rate).",
    };
  }
  const label = String(
    property(reaction.properties, "tuvx", "label") ??
      property(reaction.properties, "cam_chem", "rate") ??
      (reaction.name || `J${reaction.index}`),
  ).replace(/[^A-Za-z0-9_]/g, "_");
  return {
    rate: scaled(reaction, `j(Pj_${label})`),
    photolysisRates: [label],
  };
};
