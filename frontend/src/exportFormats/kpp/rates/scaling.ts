import { ExportReaction, rateParameter } from "../../shared/exportModel";
import { fortranReal } from "../fortran";

/** Multiplies a rate by the scaling factor of the reaction, if it is not 1. */
export const scaled = (reaction: ExportReaction, rate: string, factor = 1) => {
  const scaling = rateParameter(reaction, "scaling factor", 1) * factor;
  return scaling === 1 ? rate : `${fortranReal(scaling)} * ${rate}`;
};
