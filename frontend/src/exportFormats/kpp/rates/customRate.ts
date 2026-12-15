import { ExportReaction, property } from "../../shared/exportModel";
import { scaled } from "./scaling";
import { RateResult } from "./types";

// A WRF-Chem custom rate (wrf_chem.custom_rate) replaces the rate of a
// reaction of any type. The user wrote its Fortran function in
// wrf_chem.custom_rate_code, and the .def file copies it without a change.

/** The name of the Fortran function of a custom rate, such as usr_CO_OH. */
const functionName = (code: string) =>
  /FUNCTION\s+([A-Za-z0-9_]+)/i.exec(code)?.[1] ?? code;

/** Gives the custom rate of the reaction, or null if it has none. */
export const customRate = (reaction: ExportReaction): RateResult | null => {
  const rate = property(reaction.properties, "wrf_chem", "custom_rate");
  if (typeof rate !== "string" || !rate.trim()) return null;
  const code = property(reaction.properties, "wrf_chem", "custom_rate_code");
  return {
    rate: scaled(reaction, rate.trim()),
    functions:
      typeof code === "string" && code.trim()
        ? [
            {
              name: functionName(code),
              why: `The WRF-Chem custom rate of ${reaction.name || `reaction ${reaction.index}`} (wrf_chem.custom_rate_code).`,
              code,
            },
          ]
        : [],
  };
};
