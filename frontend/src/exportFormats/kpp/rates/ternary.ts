import { rateParameter } from "../../shared/exportModel";
import { FortranFunction, fortranReal } from "../fortran";
import { troeArguments } from "./troe";
import { RateWriter } from "./types";

// Ternary chemical activation rates. KPP has no such rate, so the .def file
// gets a Fortran function.

/** k = k0 / (1 + k0 [M] / kinf) Fc^(1 / (1 + (log10(k0 [M] / kinf) / N)^2)) */
export const MUSICA_TERNARY: FortranFunction = {
  name: "MUSICA_TERNARY",
  why: "The ternary chemical activation rate of MUSICA.",
  code: `REAL(kind=dp) FUNCTION MUSICA_TERNARY( k0_A, k0_B, k0_C, kinf_A, kinf_B, kinf_C, Fc, N, temp, cair )
    REAL(kind=dp), INTENT(IN) :: k0_A, k0_B, k0_C, kinf_A, kinf_B, kinf_C, Fc, N
    REAL(kind=dp), INTENT(IN) :: temp      ! temperature [K]
    REAL(kind=dp), INTENT(IN) :: cair      ! air concentration [molecules/cm3]
    REAL(kind=dp) :: k0, kinf, ratio

    k0    = k0_A * EXP(k0_C / temp) * (temp / 300._dp)**k0_B
    kinf  = kinf_A * EXP(kinf_C / temp) * (temp / 300._dp)**kinf_B
    ratio = k0 * cair / kinf
    MUSICA_TERNARY = k0 / (1._dp + ratio) * Fc**(1._dp / (1._dp + (LOG10(ratio) / N)**2))

END FUNCTION MUSICA_TERNARY
`,
};

export const ternaryRate: RateWriter = (reaction) => ({
  rate: `MUSICA_TERNARY(${troeArguments(reaction).join(", ")}, TEMP, C_M)`,
  functions: [MUSICA_TERNARY],
});

/**
 * k = kf + kint (1 - kf / kinf), and kf is the Troe rate. Each of k0, kinf,
 * and kint is A exp(C / T) (T / D)^B.
 */
export const MUSICA_TERNARY_JPL19: FortranFunction = {
  name: "MUSICA_TERNARY_JPL19",
  why: "The JPL-19 ternary chemical activation rate of MUSICA.",
  code: `REAL(kind=dp) FUNCTION MUSICA_TERNARY_JPL19( k0_A, k0_B, k0_C, k0_D, kinf_A, kinf_B, kinf_C, kinf_D, kint_A, kint_B, kint_C, kint_D, Fc, N, temp, cair )
    REAL(kind=dp), INTENT(IN) :: k0_A, k0_B, k0_C, k0_D, kinf_A, kinf_B, kinf_C, kinf_D
    REAL(kind=dp), INTENT(IN) :: kint_A, kint_B, kint_C, kint_D, Fc, N
    REAL(kind=dp), INTENT(IN) :: temp      ! temperature [K]
    REAL(kind=dp), INTENT(IN) :: cair      ! air concentration [molecules/cm3]
    REAL(kind=dp) :: k0, kinf, kint, ratio, kf

    k0    = k0_A * EXP(k0_C / temp) * (temp / k0_D)**k0_B
    kinf  = kinf_A * EXP(kinf_C / temp) * (temp / kinf_D)**kinf_B
    kint  = kint_A * EXP(kint_C / temp) * (temp / kint_D)**kint_B
    ratio = k0 * cair / kinf
    kf    = k0 * cair / (1._dp + ratio) * Fc**(1._dp / (1._dp + (LOG10(ratio) / N)**2))
    MUSICA_TERNARY_JPL19 = kf + kint * (1._dp - kf / kinf)

END FUNCTION MUSICA_TERNARY_JPL19
`,
};

export const ternaryJpl19Rate: RateWriter = (reaction) => {
  const args = [
    rateParameter(reaction, "k0_A", 1),
    rateParameter(reaction, "k0_B"),
    rateParameter(reaction, "k0_C"),
    rateParameter(reaction, "k0_D", 298),
    rateParameter(reaction, "kinf_A", 1),
    rateParameter(reaction, "kinf_B"),
    rateParameter(reaction, "kinf_C"),
    rateParameter(reaction, "kinf_D", 298),
    rateParameter(reaction, "kint_A", 1),
    rateParameter(reaction, "kint_B"),
    rateParameter(reaction, "kint_C"),
    rateParameter(reaction, "kint_D", 298),
    rateParameter(reaction, "Fc", 0.6),
    rateParameter(reaction, "N", 1),
  ].map(fortranReal);
  return {
    rate: `MUSICA_TERNARY_JPL19(${args.join(", ")}, TEMP, C_M)`,
    functions: [MUSICA_TERNARY_JPL19],
  };
};
