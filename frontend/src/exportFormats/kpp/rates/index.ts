import { ReactionTypeName } from "../../../types/chemistryModels";
import { ExportReaction } from "../../shared/exportModel";
import { arrheniusRate, taylorSeriesRate } from "./arrhenius";
import { customRate } from "./customRate";
import { photolysisRate } from "./photolysis";
import { ternaryJpl19Rate, ternaryRate } from "./ternary";
import { troeRate } from "./troe";
import { tunnelingRate } from "./tunneling";
import { RateOptions, RateResult, RateWriter } from "./types";

// The rate of each reaction type in KPP. To stop the export of a type,
// remove its line here. The reactions of that type then get a problem.

const RATE_WRITERS: Partial<Record<ReactionTypeName, RateWriter>> = {
  ARRHENIUS: arrheniusRate,
  TAYLOR_SERIES: taylorSeriesRate,
  TUNNELING: tunnelingRate,
  TROE: troeRate,
  TERNARY_CHEMICAL_ACTIVATION: ternaryRate,
  TERNARY_CHEMICAL_ACTIVATION_JPL19: ternaryJpl19Rate,
  PHOTOLYSIS: photolysisRate,
};

/** Why KPP cannot write a type, when the general message is not clear. */
const NOT_SUPPORTED: Partial<Record<ReactionTypeName, string>> = {
  SURFACE: "KPP has no rate for a surface reaction.",
  BRANCHED_NO_RO2: "KPP has no rate for a branched reaction.",
};

const NO_RATE =
  "The reaction has no rate in the file and no WRF-Chem custom rate (wrf_chem.custom_rate).";

/** The reaction types that KPP can write without a custom rate. */
export const KPP_REACTION_TYPES = Object.keys(RATE_WRITERS);

/**
 * Gives the rate of a reaction as a Fortran expression, or a problem when
 * KPP cannot express it. A WRF-Chem custom rate comes first.
 */
export const kppRate = (
  reaction: ExportReaction,
  options: RateOptions,
): RateResult => {
  const custom = customRate(reaction);
  if (custom) return custom;
  const writer = RATE_WRITERS[reaction.type];
  if (writer) return writer(reaction, options);
  return { problem: NOT_SUPPORTED[reaction.type] ?? NO_RATE };
};

export type { RateOptions, RateResult };
