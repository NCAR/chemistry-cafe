import { FortranFunction } from "../fortran";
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
