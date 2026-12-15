import { ExportReaction } from "../../shared/exportModel";
import { FortranFunction } from "../fortran";

/** The settings of a KPP variant that change the rates. */
export type RateOptions = {
  /** If true, a Troe rate uses JPL_TROE when it can. */
  jplTroe: boolean;
  /** If true, a photolysis reaction needs a WRF-Chem photolysis rate. */
  wrfPhotolysis: boolean;
};

export type RateResult =
  | {
      /** The rate as a Fortran expression. */
      rate: string;
      /** The Fortran functions that the rate calls. */
      functions?: FortranFunction[];
      /** The photolysis rates (j) that the user must give, for plain KPP. */
      photolysisRates?: string[];
    }
  | {
      /** Why KPP cannot write the rate. */
      problem: string;
    };

/** Writes the rate of a reaction of one type. */
export type RateWriter = (
  reaction: ExportReaction,
  options: RateOptions,
) => RateResult;
