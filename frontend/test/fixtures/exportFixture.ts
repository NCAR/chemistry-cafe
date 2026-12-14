import { deserializeMechanism } from "../../src/helpers/musicaAdapter";
import { fromDisplayValue } from "../../src/helpers/rateUnits";
import { Family, Mechanism } from "../../src/types/chemistryModels";

// A small mechanism for the tests of the text exporters. The rate values are
// given in molecule units and stored in SI units, as the app stores them.

/** Converts a molecule value of a parameter with the given order to SI. */
export const si = (value: number, order: number) =>
  fromDisplayValue(value, "Molecule", order);

export const buildExportFamily = (): {
  family: Family;
  mechanism: Mechanism;
} => {
  const parsed = deserializeMechanism({
    version: "1.0.0",
    name: "Chapman",
    __cam_chem: {
      fixed: ["N2"],
      not_transported: ["O1D"],
      external_forcing: [{ species: "NO", forcing: "File" }],
    },
    species: [
      { name: "O3", __formula: "O3", __cam_chem: { solve: "implicit" } },
      { name: "O", __formula: "O" },
      { name: "O1D", __formula: "O" },
      { name: "O2", __formula: "O2" },
      { name: "NO", __formula: "NO" },
      { name: "NO2", __formula: "NO2" },
      { name: "N2", __formula: "N2" },
      { name: "M", "is third body": true },
      { name: "CO", __cam_chem: { solve: "explicit" } },
      { name: "CO2" },
    ],
    phases: [
      {
        name: "gas",
        species: [
          "O3",
          "O",
          "O1D",
          "O2",
          "NO",
          "NO2",
          "N2",
          "M",
          "CO",
          "CO2",
        ].map((name) => ({ name })),
      },
    ],
    reactions: [
      {
        type: "PHOTOLYSIS",
        name: "jo3_a",
        "gas phase": "gas",
        "scaling factor": 1,
        reactants: [{ name: "O3" }],
        products: [{ name: "O1D" }, { name: "O2" }],
        __cam_chem: { rate: "jo3_a" },
        __wrf_chem: { photo_rate: "o31d", photo_rate_coefficient: 1 },
      },
      {
        type: "ARRHENIUS",
        name: "NO_O3",
        "gas phase": "gas",
        A: si(3e-12, 2),
        C: -1500,
        reactants: [{ name: "NO" }, { name: "O3" }],
        products: [{ name: "NO2" }, { name: "O2" }],
      },
      {
        type: "ARRHENIUS",
        name: "O_O2_M",
        "gas phase": "gas",
        A: si(6e-34, 3),
        B: -2.4,
        D: 300,
        reactants: [{ name: "O" }, { name: "O2" }, { name: "M" }],
        products: [{ name: "O3" }, { name: "M" }],
        __cam_chem: { cph: 101.39 },
      },
      {
        type: "TROE",
        name: "NO_O_M",
        "gas phase": "gas",
        k0_A: si(9.1e-32, 3),
        k0_B: -1.5,
        kinf_A: si(3e-11, 2),
        kinf_B: 0,
        Fc: 0.6,
        N: 1,
        reactants: [{ name: "NO" }, { name: "O" }],
        products: [{ name: "NO2" }],
      },
      {
        type: "USER_DEFINED",
        name: "usr_CO_OH",
        "gas phase": "gas",
        "scaling factor": 1,
        reactants: [{ name: "CO" }],
        products: [{ name: "CO2", coefficient: 0.5 }],
        __wrf_chem: {
          custom_rate: "usr_CO_OH( temp, c_m )",
          custom_rate_code:
            "REAL(KIND=dp) FUNCTION usr_CO_OH( temp, c_m )\n  usr_CO_OH = 1.5e-13_dp\nEND FUNCTION usr_CO_OH",
        },
      },
      {
        type: "SURFACE",
        name: "N2O5_aer",
        "gas phase": "gas",
        "reaction probability": 0.1,
        "gas-phase species": "NO2",
        "gas-phase products": [{ name: "NO", coefficient: 2 }],
      },
    ],
  });
  const family: Family = {
    ...parsed,
    name: "Test family",
    reactionGroups: [
      {
        id: "group-ox" as Family["id"],
        name: "odd-oxygen",
        description: null,
        sortOrder: 1,
      },
    ],
  };
  // The Arrhenius and Troe reactions are in the odd-oxygen group.
  family.reactions = family.reactions.map((r) =>
    r.type === "ARRHENIUS" || r.type === "TROE"
      ? { ...r, reactionGroupId: "group-ox" as Family["id"] }
      : r,
  );
  return { family, mechanism: family.mechanisms[0] };
};
