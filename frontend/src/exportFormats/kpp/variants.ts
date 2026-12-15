import { ExportModel } from "../shared/exportModel";
import { FortranFunction } from "./fortran";
import { henrysLawFile } from "./henrysLaw";
import { BOXMOX_SETUP, WRF_RATE_HELPERS } from "./oldCafe";
import { RateOptions } from "./rates";

// The differences between plain KPP, WRF-Chem and BOXMOX. All three use the
// same writer (writer.ts). WRF-Chem and BOXMOX get the same .spc and .eqn
// files, as in the old Chemistry Cafe. Only the .def file is different.

export type KppVariant = "kpp" | "wrf" | "boxmox";

export type KppVariantSettings = {
  /** The atoms file that the .def file includes. */
  atoms: string;
  rates: RateOptions;
  /** If true, the WRF-Chem species diagnostics become products. */
  speciesDiagnostics: boolean;
  /** The lines of the .def file between the #include lines and the rates. */
  setup: (photolysisRates: string[]) => string[];
  /** The Fortran functions that the .def file has after the rate functions. */
  functions: FortranFunction[];
  /** More files of the variant, by name. */
  extraFiles?: (model: ExportModel, base: string) => Record<string, string>;
};

/** A plain KPP model: the .def file declares C_M and the photolysis rates. */
const plainKppSetup = (photolysisRates: string[]) => [
  "",
  "#LANGUAGE Fortran90",
  "#INTEGRATOR rosenbrock",
  "",
  "#INLINE F90_GLOBAL",
  "  ! The air density [molecule cm-3], which the Troe rates use.",
  "  REAL(kind=dp) :: C_M",
  ...(photolysisRates.length
    ? [
        "  ! The photolysis rates [s-1]. Set them before each time step.",
        `  INTEGER, PARAMETER :: ${photolysisRates.map((p, i) => `Pj_${p} = ${i + 1}`).join(", ")}`,
        `  REAL(kind=dp) :: j(${photolysisRates.length}) = 0._dp`,
      ]
    : []),
  "#ENDINLINE",
  "",
  "#INLINE F90_RCONST",
  "  C_M = C(ind_M)",
  "#ENDINLINE",
];

export const KPP_VARIANTS: Record<KppVariant, KppVariantSettings> = {
  kpp: {
    atoms: "atoms",
    rates: { jplTroe: false, wrfPhotolysis: false },
    speciesDiagnostics: false,
    setup: plainKppSetup,
    functions: [],
  },
  wrf: {
    atoms: "atoms_red",
    rates: { jplTroe: true, wrfPhotolysis: true },
    speciesDiagnostics: true,
    setup: () => [],
    functions: [WRF_RATE_HELPERS],
    extraFiles: (model, base) => ({ [`${base}.hnr`]: henrysLawFile(model) }),
  },
  boxmox: {
    atoms: "atoms_red",
    rates: { jplTroe: true, wrfPhotolysis: true },
    speciesDiagnostics: true,
    // BOXMOX_SETUP defines c_m. Fortran does not see the case, so C_M is c_m.
    setup: () => [BOXMOX_SETUP],
    functions: [WRF_RATE_HELPERS],
  },
};
