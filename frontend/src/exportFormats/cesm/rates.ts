import {
  ExportReaction,
  formatNumber,
  property,
  rateParameter,
} from "../shared/exportModel";

// The rates of the CAM chemistry preprocessor. A rate is a list of numbers
// after the reaction, in molecule cm-3 units:
//   Arrhenius  ; A, C               k = A exp(C/T)
//   Troe       ; k0, n, kinf, m, Fc k0 (300/T)^n and kinf (300/T)^m
//   CAM user   (no numbers)         CAM computes the rate in its own code
// Photolysis has no numbers. Its label is the name of the rate.

export type CesmRate = { rate: string } | { problem: string };

const numbers = (values: number[]) =>
  values.map((v) => formatNumber(v)).join(", ");

const arrheniusRate = (reaction: ExportReaction): CesmRate => {
  if (rateParameter(reaction, "B") !== 0) {
    return {
      problem:
        "CESM has no (T/D)^B term in its Arrhenius rate, so it cannot express B.",
    };
  }
  if (rateParameter(reaction, "E") !== 0) {
    return {
      problem:
        "CESM has no pressure in its Arrhenius rate, so it cannot express E.",
    };
  }
  const a = rateParameter(reaction, "A", 1);
  const c = rateParameter(reaction, "C");
  return { rate: c === 0 ? numbers([a]) : numbers([a, c]) };
};

const troeRate = (reaction: ExportReaction): CesmRate => {
  if (
    rateParameter(reaction, "k0_C") !== 0 ||
    rateParameter(reaction, "kinf_C") !== 0 ||
    rateParameter(reaction, "N", 1) !== 1
  ) {
    return {
      problem:
        "The CESM Troe rate has no exp(C/T) terms and has N = 1, so it cannot express this reaction.",
    };
  }
  return {
    rate: numbers([
      rateParameter(reaction, "k0_A", 1),
      -rateParameter(reaction, "k0_B"),
      rateParameter(reaction, "kinf_A", 1),
      -rateParameter(reaction, "kinf_B"),
      rateParameter(reaction, "Fc", 0.6),
    ]),
  };
};

/**
 * A CAM user rate (usr_*) has no numbers, because CAM computes it. The old
 * Chemistry Cafe kept the numbers of some of them (cam_chem.rate_parameters),
 * and wrote each number that is not null.
 */
const userRate = (reaction: ExportReaction): CesmRate => {
  const parameters = property(
    reaction.properties,
    "cam_chem",
    "rate_parameters",
  );
  if (!Array.isArray(parameters)) return { rate: "" };
  return {
    rate: parameters
      .map((v) => (typeof v === "number" ? formatNumber(v) : null))
      .filter((v): v is string => v !== null)
      .join(", "),
  };
};

/** Gives the rate of a reaction that is not a photolysis. */
export const cesmRate = (reaction: ExportReaction): CesmRate => {
  switch (reaction.type) {
    case "ARRHENIUS":
      return arrheniusRate(reaction);
    case "TROE":
      return troeRate(reaction);
    case "USER_DEFINED":
      return userRate(reaction);
    default:
      return {
        problem: `CESM has no rate of the ${reaction.type} type.`,
      };
  }
};

/** Gives the CAM rate name of a photolysis, such as jno2 or jpan->,0.5*jno2. */
export const photolysisRateName = (reaction: ExportReaction): string => {
  const rate = property(reaction.properties, "cam_chem", "rate");
  return typeof rate === "string" && rate.trim()
    ? rate.trim()
    : reaction.name || `j${reaction.index}`;
};
