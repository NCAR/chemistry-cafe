import { ExportReaction, rateParameter } from "../../shared/exportModel";
import { fortranReal } from "../fortran";
import { RateResult, RateWriter } from "./types";

// Arrhenius and Taylor series rates. These are inline Fortran expressions.

const NO_PRESSURE: RateResult = {
  problem:
    "KPP has no pressure in its rates, so it cannot express the E parameter.",
};

/** Writes A exp(C/T) (T/D)^B as a Fortran expression. */
export const arrheniusExpression = (reaction: ExportReaction) => {
  const a = rateParameter(reaction, "A", 1);
  const b = rateParameter(reaction, "B");
  const c = rateParameter(reaction, "C");
  const d = rateParameter(reaction, "D", 300);
  let rate = fortranReal(a);
  if (c !== 0) rate += ` * EXP(${fortranReal(c)} / TEMP)`;
  if (b !== 0) rate += ` * (TEMP / ${fortranReal(d)})**(${fortranReal(b)})`;
  return rate;
};

export const arrheniusRate: RateWriter = (reaction) =>
  rateParameter(reaction, "E") !== 0
    ? NO_PRESSURE
    : { rate: arrheniusExpression(reaction) };

/** The Arrhenius expression times c0 + c1 T + c2 T^2 + ... */
export const taylorSeriesRate: RateWriter = (reaction) => {
  if (rateParameter(reaction, "E") !== 0) return NO_PRESSURE;
  const coefficients = Array.isArray(reaction.v1["taylor coefficients"])
    ? (reaction.v1["taylor coefficients"] as number[])
    : [];
  const series = coefficients
    .map((c, i) =>
      i === 0 ? fortranReal(c) : `${fortranReal(c)} * TEMP**${i}`,
    )
    .join(" + ");
  const arrhenius = arrheniusExpression(reaction);
  return { rate: series ? `${arrhenius} * (${series})` : arrhenius };
};
