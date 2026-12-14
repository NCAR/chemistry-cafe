import { ExportReaction, rateParameter } from "../../shared/exportModel";
import { FortranFunction, fortranReal } from "../fortran";
import { RateWriter } from "./types";

// Troe rates. KPP has no Troe rate of the MUSICA form, so the .def file
// gets a Fortran function. WRF-Chem and BOXMOX use JPL_TROE of the old
// Chemistry Cafe when the reaction fits it: no C terms and N = 1.

/** The Troe rate of the old WRF-Chem and BOXMOX files (data/*.def). */
export const JPL_TROE: FortranFunction = {
  name: "JPL_TROE",
  why: "The Troe rate of the old WRF-Chem and BOXMOX definition files.",
  code: `REAL(kind=dp) FUNCTION JPL_TROE( k0_300K, n, kinf_300K, m, base, temp, cair )

!------------------------------------------------------------
! ... dummy arguments
!------------------------------------------------------------
    REAL(kind=dp), INTENT(IN) :: base      ! base expononent
    REAL(kind=dp), INTENT(IN) :: temp      ! temperature [K]
    REAL(kind=dp), INTENT(IN) :: cair      ! air concentration [molecules/cm3]
    REAL(kind=dp), INTENT(IN) :: k0_300K   ! low pressure limit at 300 K
    REAL(kind=dp), INTENT(IN) :: n         ! exponent for low pressure limit
    REAL(kind=dp), INTENT(IN) :: kinf_300K ! high pressure limit at 300 K
    REAL(kind=dp), INTENT(IN) :: m         ! exponent for high pressure limit

!------------------------------------------------------------
! ... local variables
!------------------------------------------------------------
    REAL(kind=dp)  :: zt_help, k0_T, kinf_T, k_ratio

    zt_help = 300._dp/temp
    k0_T    = k0_300K   * zt_help**(n) * cair ! k_0   at current T
    kinf_T  = kinf_300K * zt_help**(m)        ! k_inf at current T
    k_ratio = k0_T/kinf_T

    JPL_TROE = k0_T/(1._dp + k_ratio)*base**(1._dp/(1._dp + LOG10(k_ratio)**2))

END FUNCTION JPL_TROE
`,
};

/** k = k0 [M] / (1 + k0 [M] / kinf) Fc^(1 / (1 + (log10(k0 [M] / kinf) / N)^2)) */
export const MUSICA_TROE: FortranFunction = {
  name: "MUSICA_TROE",
  why: "The Troe rate of MUSICA, for the Troe reactions that JPL_TROE cannot express.",
  code: `REAL(kind=dp) FUNCTION MUSICA_TROE( k0_A, k0_B, k0_C, kinf_A, kinf_B, kinf_C, Fc, N, temp, cair )
    REAL(kind=dp), INTENT(IN) :: k0_A, k0_B, k0_C, kinf_A, kinf_B, kinf_C, Fc, N
    REAL(kind=dp), INTENT(IN) :: temp      ! temperature [K]
    REAL(kind=dp), INTENT(IN) :: cair      ! air concentration [molecules/cm3]
    REAL(kind=dp) :: k0, kinf, ratio

    k0    = k0_A * EXP(k0_C / temp) * (temp / 300._dp)**k0_B
    kinf  = kinf_A * EXP(kinf_C / temp) * (temp / 300._dp)**kinf_B
    ratio = k0 * cair / kinf
    MUSICA_TROE = k0 * cair / (1._dp + ratio) * Fc**(1._dp / (1._dp + (LOG10(ratio) / N)**2))

END FUNCTION MUSICA_TROE
`,
};

/** The k0_A to N parameters of a Troe or ternary reaction, as Fortran reals. */
export const troeArguments = (reaction: ExportReaction) =>
  [
    rateParameter(reaction, "k0_A", 1),
    rateParameter(reaction, "k0_B"),
    rateParameter(reaction, "k0_C"),
    rateParameter(reaction, "kinf_A", 1),
    rateParameter(reaction, "kinf_B"),
    rateParameter(reaction, "kinf_C"),
    rateParameter(reaction, "Fc", 0.6),
    rateParameter(reaction, "N", 1),
  ].map(fortranReal);

const fitsJplTroe = (reaction: ExportReaction) =>
  rateParameter(reaction, "k0_C") === 0 &&
  rateParameter(reaction, "kinf_C") === 0 &&
  rateParameter(reaction, "N", 1) === 1;

export const troeRate: RateWriter = (reaction, options) => {
  const args = troeArguments(reaction);
  if (options.jplTroe && fitsJplTroe(reaction)) {
    const [k0A, , , kinfA, , , fc] = args;
    // JPL_TROE uses (300/T)^n, and MUSICA uses (T/300)^B, so n = -B.
    const negate = (key: string) => fortranReal(-rateParameter(reaction, key));
    return {
      rate: `JPL_TROE(${k0A}, ${negate("k0_B")}, ${kinfA}, ${negate("kinf_B")}, ${fc}, TEMP, C_M)`,
      functions: [JPL_TROE],
    };
  }
  return {
    rate: `MUSICA_TROE(${args.join(", ")}, TEMP, C_M)`,
    functions: [MUSICA_TROE],
  };
};
