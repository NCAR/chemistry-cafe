import { rateParameter } from "../../shared/exportModel";
import { fortranReal } from "../fortran";
import { RateWriter } from "./types";

/** A exp(-B/T) exp(C/T^3), as an inline Fortran expression. */
export const tunnelingRate: RateWriter = (reaction) => {
  const b = rateParameter(reaction, "B");
  const c = rateParameter(reaction, "C");
  let rate = fortranReal(rateParameter(reaction, "A", 1));
  if (b !== 0) rate += ` * EXP(${fortranReal(-b)} / TEMP)`;
  if (c !== 0) rate += ` * EXP(${fortranReal(c)} / TEMP**3)`;
  return { rate };
};
