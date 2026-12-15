import { formatNumber } from "../shared/exportModel";

// The KPP rates are Fortran. Each Fortran function that a .def file has is a
// FortranFunction, with the reason that the file needs it. The .def file
// writes the reason as a comment above the function.

export type FortranFunction = {
  /** The name of the function. The .def file has each name one time. */
  name: string;
  /** Why the .def file has the function. */
  why: string;
  code: string;
};

/** Writes a Fortran real literal of kind dp. */
export const fortranReal = (value: number) => {
  const text = formatNumber(value);
  return `${/[.e]/.test(text) ? text : `${text}.0`}_dp`;
};

/** Writes the functions for the F90_RATES section, each with its reason. */
export const fortranFunctionsText = (functions: FortranFunction[]) =>
  functions
    .map((f) => [...f.why.split("\n").map((l) => `! ${l}`), f.code].join("\n"))
    .join("\n");
