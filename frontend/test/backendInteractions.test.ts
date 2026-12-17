import { describe, expect, test, vi } from "vitest";
import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  Species,
} from "../src/types/chemistryModels";
import {
  APIFamily,
  APIMechanism,
  APIPhase,
  APIReaction,
  APISpecies,
  APIUser,
} from "../src/API/API_Interfaces";
import {
  apiToFrontendFamily,
  apiToFrontendMechanism,
  apiToFrontendPhase,
  apiToFrontendReaction,
  apiToFrontendSpecies,
  frontendToAPIFamily,
  frontendToAPIMechanism,
  frontendToAPIPhase,
  frontendToAPIReaction,
  frontendToAPISpecies,
  saveFamilyChanges,
  uploadFamily,
} from "../src/helpers/backendInteractions";
import { UUID } from "crypto";
import axios, { AxiosHeaders, AxiosResponse } from "axios";

const user: APIUser = {
  id: "00000000-0000-0000-0000-000000000000",
  username: "Test User",
  role: "",
};

const frontendSpecies: Species = {
  id: "00000000-0000-0000-0000-000000000000",
  name: "Test Species",
  description: "Test Description",
};

const apiSpecies: APISpecies = {
  id: frontendSpecies.id as UUID,
  name: frontendSpecies.name,
  description: frontendSpecies.description,
};

const frontendPhase: Phase = {
  id: "00000000-0000-0000-0000-000000000000",
  name: "gas",
  description: null,
  speciesIds: [apiSpecies.id],
};

const apiPhase: APIPhase = {
  id: frontendPhase.id as UUID,
  name: frontendPhase.name,
  species: [],
};

const frontendReaction: Reaction = {
  id: "00000000-0000-0000-0000-000000000000",
  name: "",
  description: "Test Description",
  type: "ARRHENIUS",
  reactants: [],
  products: [],
  attributes: {},
};

const apiReaction: APIReaction = {
  id: frontendReaction.id as UUID,
  name: frontendReaction.name,
  description: frontendReaction.description!,
  createdDate: "",
  updatedDate: "",
  reactants: [],
  reactionType: frontendReaction.type,
  products: [],
};

const frontendMechanism: Mechanism = {
  id: "00000000-0000-0000-0000-000000000000",
  name: "Test Mechanism",
  description: null,
  familyId: "00000000-0000-0000-0000-000000000000",
  speciesIds: [frontendSpecies.id],
  reactionIds: [frontendReaction.id],
  phaseIds: [frontendPhase.id],
};

const apiMechanism: APIMechanism = {
  id: frontendMechanism.id as UUID,
  name: frontendMechanism.name,
  species: [],
  phases: [],
  reactions: [],
  familyId: frontendMechanism.familyId as UUID,
};

const frontendFamily: Family = {
  owner: user,
  id: "00000000-0000-0000-0000-000000000000",
  name: "Test Family",
  description: "Test Description",
  mechanisms: [frontendMechanism],
  species: [frontendSpecies],
  reactions: [frontendReaction],
  phases: [frontendPhase],
};

const apiFamily: APIFamily = {
  id: frontendFamily.id as UUID,
  name: frontendFamily.name,
  description: frontendFamily.description,
  owner: user,
  species: [apiSpecies],
  reactions: [apiReaction],
  phases: [apiPhase],
  mechanisms: [apiMechanism],
};

describe("Species Conversion", () => {
  test("Conversion from frontend to backend definition", () => {
    const result = frontendToAPISpecies(frontendSpecies);
    expect(result.id).toEqual(apiSpecies.id);
    expect(result.name).toEqual(apiSpecies.name);
    expect(result.description).toEqual(apiSpecies.description);
  });

  test("Conversion from backend to frontend definition", () => {
    const result = apiToFrontendSpecies(apiSpecies);
    expect(result.id).toEqual(frontendSpecies.id);
    expect(result.name).toEqual(frontendSpecies.name);
    expect(result.description).toEqual(frontendSpecies.description);
  });

  test("isThirdBody round-trips in both directions", () => {
    const thirdBodySpecies: Species = {
      ...frontendSpecies,
      name: "M",
      isThirdBody: true,
    };
    const toApi = frontendToAPISpecies(thirdBodySpecies);
    expect(toApi.isThirdBody).toBe(true);

    const apiThirdBodySpecies: APISpecies = {
      ...apiSpecies,
      isThirdBody: true,
    };
    const toFrontend = apiToFrontendSpecies(apiThirdBodySpecies);
    expect(toFrontend.isThirdBody).toBe(true);
  });
});

describe("Reaction Conversion", () => {
  test("Conversion from frontend to backend definition", () => {
    const result = frontendToAPIReaction(frontendReaction);
    expect(result.id).toEqual(apiReaction.id);
    expect(result.name).toEqual(apiReaction.name);
    expect(result.description).toEqual(apiReaction.description);
  });

  test("Conversion from backend to frontend definition", () => {
    const result = apiToFrontendReaction(apiReaction);
    expect(result.id).toEqual(frontendReaction.id);
    expect(result.name).toEqual(frontendReaction.name);
    expect(result.description).toEqual(frontendReaction.description);
  });

  test("gas phase references round-trip in both directions", () => {
    const phaseReaction: Reaction = {
      ...frontendReaction,
      gasPhaseId: "11111111-1111-1111-1111-111111111111",
      gasPhaseSpeciesId: "22222222-2222-2222-2222-222222222222",
    };
    const toApi = frontendToAPIReaction(phaseReaction, frontendFamily);
    expect(toApi.gasPhaseId).toEqual(phaseReaction.gasPhaseId);
    expect(toApi.gasPhaseSpeciesId).toEqual(phaseReaction.gasPhaseSpeciesId);

    const apiPhaseReaction: APIReaction = {
      ...apiReaction,
      gasPhaseId: phaseReaction.gasPhaseId,
      gasPhaseSpeciesId: phaseReaction.gasPhaseSpeciesId,
    };
    const toFrontend = apiToFrontendReaction(apiPhaseReaction);
    expect(toFrontend.gasPhaseId).toEqual(phaseReaction.gasPhaseId);
    expect(toFrontend.gasPhaseSpeciesId).toEqual(
      phaseReaction.gasPhaseSpeciesId,
    );
  });
});

describe("Arrhenius parameter translation", () => {
  const arrheniusReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "arr",
    description: "",
    type: "ARRHENIUS",
    reactants: [],
    products: [],
    attributes: {
      A: { key: "A", value: 1.2e-11 },
      B: { key: "B", value: 0 },
      Ea: { key: "Ea", value: 100 },
      D: { key: "D", value: 300 },
      E: { key: "E", value: 0 },
    },
  };

  test("frontendToAPIReaction writes params to the arrhenius field, not the attribute lists", () => {
    const result = frontendToAPIReaction(arrheniusReaction);
    expect(result.arrhenius).toEqual({
      a: 1.2e-11,
      b: 0,
      c: null,
      ea: 100,
      d: 300,
      e: 0,
    });
  });

  test("apiToFrontendReaction reads the arrhenius field into reaction.attributes", () => {
    const apiArrhenius: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "arr",
      reactionType: "ARRHENIUS",
      arrhenius: { a: 1.2e-11, b: 0, ea: 100, d: 300, e: 0 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiArrhenius);
    expect(result.attributes["A"].value).toBe(1.2e-11);
    expect(result.attributes["Ea"].value).toBe(100);
    expect(result.attributes["D"].value).toBe(300);
    // C was not provided, so it must not appear in the bag.
    expect(result.attributes["C"]).toBeUndefined();
  });
});

describe("Tunneling parameter translation", () => {
  const tunnelingReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "tun",
    description: "",
    type: "TUNNELING",
    reactants: [],
    products: [],
    attributes: {
      A: { key: "A", value: 1.2e-11 },
      B: { key: "B", value: 0 },
      C: { key: "C", value: 300 },
    },
  };

  test("frontendToAPIReaction writes params to the tunneling field, not the attribute lists", () => {
    const result = frontendToAPIReaction(tunnelingReaction);
    expect(result.tunneling).toEqual({
      a: 1.2e-11,
      b: 0,
      c: 300,
    });
  });

  test("apiToFrontendReaction reads the tunneling field into reaction.attributes", () => {
    const apiTunneling: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "tun",
      reactionType: "TUNNELING",
      tunneling: { a: 1.2e-11, b: 0, c: 300 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiTunneling);
    expect(result.attributes["A"].value).toBe(1.2e-11);
    expect(result.attributes["B"].value).toBe(0);
    expect(result.attributes["C"].value).toBe(300);
  });
});

describe("Troe parameter translation", () => {
  const troeReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "troe",
    description: "",
    type: "TROE",
    reactants: [],
    products: [],
    attributes: {
      k0A: { key: "k0A", value: 1.2e-11 },
      k0B: { key: "k0B", value: 0 },
      k0C: { key: "k0C", value: 300 },
      kinfA: { key: "kinfA", value: 1.0 },
      kinfB: { key: "kinfB", value: 0 },
      kinfC: { key: "kinfC", value: 0 },
      Fc: { key: "Fc", value: 0.6 },
      N: { key: "N", value: 1.0 },
    },
  };

  test("frontendToAPIReaction writes params to the troe field, not the attribute lists", () => {
    const result = frontendToAPIReaction(troeReaction);
    expect(result.troe).toEqual({
      k0A: 1.2e-11,
      k0B: 0,
      k0C: 300,
      kinfA: 1.0,
      kinfB: 0,
      kinfC: 0,
      fc: 0.6,
      n: 1.0,
    });
  });

  test("apiToFrontendReaction reads the troe field into reaction.attributes", () => {
    const apiTroe: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "troe",
      reactionType: "TROE",
      troe: {
        k0A: 1.2e-11,
        k0B: 0,
        k0C: 300,
        kinfA: 1.0,
        kinfB: 0,
        kinfC: 0,
        fc: 0.6,
        n: 1.0,
      },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiTroe);
    expect(result.attributes["k0A"].value).toBe(1.2e-11);
    expect(result.attributes["k0C"].value).toBe(300);
    expect(result.attributes["kinfA"].value).toBe(1.0);
    expect(result.attributes["Fc"].value).toBe(0.6);
    expect(result.attributes["N"].value).toBe(1.0);
  });
});

describe("Ternary Chemical Activation parameter translation", () => {
  const tcaReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "tca",
    description: "",
    type: "TERNARY_CHEMICAL_ACTIVATION",
    reactants: [],
    products: [],
    attributes: {
      k0A: { key: "k0A", value: 1.2e-11 },
      k0B: { key: "k0B", value: 0 },
      k0C: { key: "k0C", value: 300 },
      kinfA: { key: "kinfA", value: 1.0 },
      kinfB: { key: "kinfB", value: 0 },
      kinfC: { key: "kinfC", value: 0 },
      Fc: { key: "Fc", value: 0.6 },
      N: { key: "N", value: 1.0 },
    },
  };

  test("frontendToAPIReaction writes params to the ternaryChemicalActivation field, not the attribute lists", () => {
    const result = frontendToAPIReaction(tcaReaction);
    expect(result.ternaryChemicalActivation).toEqual({
      k0A: 1.2e-11,
      k0B: 0,
      k0C: 300,
      kinfA: 1.0,
      kinfB: 0,
      kinfC: 0,
      fc: 0.6,
      n: 1.0,
    });
  });

  test("apiToFrontendReaction reads the ternaryChemicalActivation field into reaction.attributes", () => {
    const apiTca: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "tca",
      reactionType: "TERNARY_CHEMICAL_ACTIVATION",
      ternaryChemicalActivation: {
        k0A: 1.2e-11,
        k0B: 0,
        k0C: 300,
        kinfA: 1.0,
        kinfB: 0,
        kinfC: 0,
        fc: 0.6,
        n: 1.0,
      },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiTca);
    expect(result.attributes["k0A"].value).toBe(1.2e-11);
    expect(result.attributes["k0C"].value).toBe(300);
    expect(result.attributes["kinfA"].value).toBe(1.0);
    expect(result.attributes["Fc"].value).toBe(0.6);
    expect(result.attributes["N"].value).toBe(1.0);
  });
});

describe("JPL-19 Ternary Chemical Activation parameter translation", () => {
  const apiParameters = {
    k0A: 2500.0,
    k0B: -2.1,
    k0C: 0,
    k0D: 298,
    kinfA: 660000.0,
    kinfB: 1.3,
    kinfC: 0,
    kinfD: 298,
    kintA: 110000.0,
    kintB: 0,
    kintC: -65,
    kintD: 298,
    fc: 0.6,
    n: 1,
  };
  const jpl19Reaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "jpl19",
    description: "",
    type: "TERNARY_CHEMICAL_ACTIVATION_JPL19",
    reactants: [],
    products: [],
    attributes: {
      k0A: { key: "k0A", value: 2500.0 },
      k0B: { key: "k0B", value: -2.1 },
      k0C: { key: "k0C", value: 0 },
      k0D: { key: "k0D", value: 298 },
      kinfA: { key: "kinfA", value: 660000.0 },
      kinfB: { key: "kinfB", value: 1.3 },
      kinfC: { key: "kinfC", value: 0 },
      kinfD: { key: "kinfD", value: 298 },
      kintA: { key: "kintA", value: 110000.0 },
      kintB: { key: "kintB", value: 0 },
      kintC: { key: "kintC", value: -65 },
      kintD: { key: "kintD", value: 298 },
      Fc: { key: "Fc", value: 0.6 },
      N: { key: "N", value: 1 },
    },
  };

  test("frontendToAPIReaction writes all 14 parameters to the ternaryChemicalActivationJpl19 field", () => {
    expect(
      frontendToAPIReaction(jpl19Reaction).ternaryChemicalActivationJpl19,
    ).toEqual(apiParameters);
  });

  test("apiToFrontendReaction reads the ternaryChemicalActivationJpl19 field into reaction.attributes", () => {
    const result = apiToFrontendReaction({
      id: "00000000-0000-0000-0000-000000000000",
      name: "jpl19",
      reactionType: "TERNARY_CHEMICAL_ACTIVATION_JPL19",
      ternaryChemicalActivationJpl19: apiParameters,
      reactants: [],
      products: [],
    });
    expect(
      Object.fromEntries(
        Object.entries(result.attributes).map(([k, a]) => [k, a.value]),
      ),
    ).toEqual(
      Object.fromEntries(
        Object.entries(jpl19Reaction.attributes).map(([k, a]) => [k, a.value]),
      ),
    );
  });
});

describe("Branched (no RO2) parameter translation", () => {
  const branchedReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "branched",
    description: "",
    type: "BRANCHED_NO_RO2",
    reactants: [],
    products: [],
    attributes: {
      X: { key: "X", value: 1.2e-11 },
      Y: { key: "Y", value: 300 },
      a0: { key: "a0", value: 0.5 },
      n: { key: "n", value: 6 },
    },
  };

  test("frontendToAPIReaction writes params to the branched field, not the attribute lists", () => {
    const result = frontendToAPIReaction(branchedReaction);
    expect(result.branched).toEqual({
      x: 1.2e-11,
      y: 300,
      a0: 0.5,
      n: 6,
    });
  });

  test("apiToFrontendReaction reads the branched field into reaction.attributes", () => {
    const apiBranched: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "branched",
      reactionType: "BRANCHED_NO_RO2",
      branched: { x: 1.2e-11, y: 300, a0: 0.5, n: 6 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiBranched);
    expect(result.attributes["X"].value).toBe(1.2e-11);
    expect(result.attributes["Y"].value).toBe(300);
    expect(result.attributes["a0"].value).toBe(0.5);
    expect(result.attributes["n"].value).toBe(6);
  });
});

describe("Taylor Series parameter translation", () => {
  const taylorSeriesReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "taylor series",
    description: "",
    type: "TAYLOR_SERIES",
    reactants: [],
    products: [],
    attributes: {
      A: { key: "A", value: 1.0 },
      B: { key: "B", value: 0.0 },
      Ea: { key: "Ea", value: 0.0 },
      D: { key: "D", value: 300.0 },
      E: { key: "E", value: 0.0 },
      taylorCoefficients: {
        key: "taylorCoefficients",
        value: [1, 2, 3],
      },
    },
  };

  test("frontendToAPIReaction writes params to the taylorSeries field, not the attribute lists", () => {
    const result = frontendToAPIReaction(taylorSeriesReaction);
    expect(result.taylorSeries).toEqual({
      a: 1.0,
      b: 0.0,
      c: null,
      ea: 0.0,
      d: 300.0,
      e: 0.0,
      taylorCoefficients: [1, 2, 3],
    });
  });

  test("apiToFrontendReaction reads the taylorSeries field into reaction.attributes", () => {
    const apiTaylorSeries: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "taylor series",
      reactionType: "TAYLOR_SERIES",
      taylorSeries: {
        a: 1.0,
        b: 0.0,
        ea: 0.0,
        d: 300.0,
        e: 0.0,
        taylorCoefficients: [1, 2, 3],
      },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiTaylorSeries);
    expect(result.attributes["A"].value).toBe(1.0);
    expect(result.attributes["B"].value).toBe(0.0);
    expect(result.attributes["Ea"].value).toBe(0.0);
    expect(result.attributes["D"].value).toBe(300.0);
    expect(result.attributes["E"].value).toBe(0.0);
    expect(result.attributes["taylorCoefficients"].value).toEqual([1, 2, 3]);
  });
});

describe("Surface parameter translation", () => {
  const surfaceReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "surface",
    description: "",
    type: "SURFACE",
    reactants: [],
    products: [],
    attributes: {
      reactionProbability: {
        key: "reactionProbability",
        value: 1.0,
      },
    },
  };

  test("frontendToAPIReaction writes params to the surface field, not the attribute lists", () => {
    const result = frontendToAPIReaction(surfaceReaction);
    expect(result.surface).toEqual({
      reactionProbability: 1.0,
    });
  });

  test("apiToFrontendReaction reads the surface field into reaction.attributes", () => {
    const apiSurface: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "surface",
      reactionType: "SURFACE",
      surface: { reactionProbability: 1.0 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiSurface);
    expect(result.attributes["reactionProbability"].value).toBe(1.0);
  });
});

describe("Emission parameter translation", () => {
  const emissionReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "emission",
    description: "",
    type: "EMISSION",
    reactants: [],
    products: [],
    attributes: {
      scalingFactor: { key: "scalingFactor", value: 1.5 },
    },
  };

  test("frontendToAPIReaction writes params to the emission field, not the attribute lists", () => {
    const result = frontendToAPIReaction(emissionReaction);
    expect(result.emission).toEqual({
      scalingFactor: 1.5,
    });
  });

  test("apiToFrontendReaction reads the emission field into reaction.attributes", () => {
    const apiEmission: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "emission",
      reactionType: "EMISSION",
      emission: { scalingFactor: 1.5 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiEmission);
    expect(result.attributes["scalingFactor"].value).toBe(1.5);
  });
});

describe("First Order Loss parameter translation", () => {
  const firstOrderLossReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "first order loss",
    description: "",
    type: "FIRST_ORDER_LOSS",
    reactants: [],
    products: [],
    attributes: {
      scalingFactor: { key: "scalingFactor", value: 2.0 },
    },
  };

  test("frontendToAPIReaction writes params to the firstOrderLoss field, not the attribute lists", () => {
    const result = frontendToAPIReaction(firstOrderLossReaction);
    expect(result.firstOrderLoss).toEqual({
      scalingFactor: 2.0,
    });
  });

  test("apiToFrontendReaction reads the firstOrderLoss field into reaction.attributes", () => {
    const apiFirstOrderLoss: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "first order loss",
      reactionType: "FIRST_ORDER_LOSS",
      firstOrderLoss: { scalingFactor: 2.0 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiFirstOrderLoss);
    expect(result.attributes["scalingFactor"].value).toBe(2.0);
  });
});

describe("Photolysis parameter translation", () => {
  const photolysisReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "photolysis",
    description: "",
    type: "PHOTOLYSIS",
    reactants: [],
    products: [],
    attributes: {
      scalingFactor: { key: "scalingFactor", value: 0.8 },
    },
  };

  test("frontendToAPIReaction writes params to the photolysis field, not the attribute lists", () => {
    const result = frontendToAPIReaction(photolysisReaction);
    expect(result.photolysis).toEqual({
      scalingFactor: 0.8,
    });
  });

  test("apiToFrontendReaction reads the photolysis field into reaction.attributes", () => {
    const apiPhotolysis: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "photolysis",
      reactionType: "PHOTOLYSIS",
      photolysis: { scalingFactor: 0.8 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiPhotolysis);
    expect(result.attributes["scalingFactor"].value).toBe(0.8);
  });
});

describe("User Defined parameter translation", () => {
  const userDefinedReaction: Reaction = {
    id: "00000000-0000-0000-0000-000000000000",
    name: "user defined",
    description: "",
    type: "USER_DEFINED",
    reactants: [],
    products: [],
    attributes: {
      scalingFactor: { key: "scalingFactor", value: 3.2 },
    },
  };

  test("frontendToAPIReaction writes params to the userDefined field, not the attribute lists", () => {
    const result = frontendToAPIReaction(userDefinedReaction);
    expect(result.userDefined).toEqual({
      scalingFactor: 3.2,
    });
  });

  test("apiToFrontendReaction reads the userDefined field into reaction.attributes", () => {
    const apiUserDefined: APIReaction = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "user defined",
      reactionType: "USER_DEFINED",
      userDefined: { scalingFactor: 3.2 },
      reactants: [],
      products: [],
    };
    const result = apiToFrontendReaction(apiUserDefined);
    expect(result.attributes["scalingFactor"].value).toBe(3.2);
  });
});

describe("Phase Conversion", () => {
  test("Conversion from frontend to backend definition", () => {
    const result = frontendToAPIPhase(frontendPhase);
    expect(result.id).toEqual(apiPhase.id);
    expect(result.name).toEqual(apiPhase.name);
  });

  test("Conversion from backend to frontend definition", () => {
    const result = apiToFrontendPhase(apiPhase);
    expect(result.id).toEqual(frontendPhase.id);
    expect(result.name).toEqual(frontendPhase.name);
  });

  test("description round-trips to the backend", () => {
    const describedPhase: Phase = {
      ...frontendPhase,
      description: "gas phase",
    };
    const result = frontendToAPIPhase(describedPhase);
    expect(result.description).toEqual("gas phase");
  });
});

describe("Mechanism Conversion", () => {
  test("Conversion from frontend to backend definition", () => {
    const result = frontendToAPIMechanism(frontendMechanism, frontendFamily);
    expect(result.id).toEqual(apiMechanism.id);
    expect(result.name).toEqual(apiMechanism.name);
  });

  test("Conversion from backend to frontend definition", () => {
    const result = apiToFrontendMechanism(apiMechanism);
    expect(result.id).toEqual(frontendMechanism.id);
    expect(result.name).toEqual(frontendMechanism.name);
  });

  test("description round-trips to the backend", () => {
    const describedMechanism: Mechanism = {
      ...frontendMechanism,
      description: "test mechanism description",
    };
    const result = frontendToAPIMechanism(describedMechanism, frontendFamily);
    expect(result.description).toEqual("test mechanism description");
  });
});

describe("Family Conversion", () => {
  test("Conversion from frontend to backend definition", () => {
    const result = frontendToAPIFamily(frontendFamily);
    expect(result.id).toEqual(apiFamily.id);
    expect(result.name).toEqual(apiFamily.name);
    expect(result.species.length).not.toBe(0);
    expect(result.reactions.length).not.toBe(0);
    expect(result.phases.length).not.toBe(0);
    expect(result.mechanisms.length).not.toBe(0);
  });

  test("Conversion from backend to frontend definition", () => {
    const result = apiToFrontendFamily(apiFamily);
    expect(result.id).toEqual(frontendFamily.id);
    expect(result.name).toEqual(frontendFamily.name);
  });

  test("Conversion to non-expanded family (shallow values)", () => {
    const result = frontendToAPIFamily(frontendFamily, false);
    expect(result.species.length).toBe(0);
    expect(result.reactions.length).toBe(0);
    expect(result.phases.length).toBe(0);
    expect(result.mechanisms.length).toBe(0);
  });
});

vi.mock("axios");

function createMockData(data: any): AxiosResponse {
  return {
    data: data,
    status: 200,
    statusText: "OK",
    headers: {},
    config: {
      headers: new AxiosHeaders({ "Content-Type": "text/plain" }),
    },
  } as AxiosResponse;
}

describe("Uploading a family", () => {
  test("Succeeds with a valid family", async () => {
    vi.spyOn(axios, "post")
      .mockResolvedValueOnce(createMockData(apiFamily))
      .mockResolvedValueOnce(createMockData(apiSpecies))
      .mockResolvedValueOnce(createMockData(apiPhase))
      .mockResolvedValueOnce(createMockData(apiReaction))
      .mockResolvedValueOnce(createMockData(apiMechanism));

    vi.spyOn(axios, "get").mockResolvedValue(createMockData(apiFamily));

    const result = await uploadFamily(frontendFamily, user);

    expect(result.id).equals(apiFamily.id);
    expect(result.species.at(0)?.id).equals(apiSpecies.id);
    expect(result.reactions.at(0)?.id).equals(apiReaction.id);
    expect(result.phases.at(0)?.id).equals(apiPhase.id);
    expect(result.mechanisms.at(0)?.id).equals(apiMechanism.id);
  });

  test("Removes localstorage version of family when uploaded", async () => {
    localStorage.setItem("localFamilies", JSON.stringify([frontendFamily]));

    vi.spyOn(axios, "post").mockResolvedValue(createMockData(apiFamily));
    vi.spyOn(axios, "get").mockResolvedValue(createMockData(apiFamily));

    await uploadFamily(frontendFamily, user);

    const stored = JSON.parse(localStorage.getItem("localFamilies") || "[]");
    expect(stored.some((f: any) => f.id === frontendFamily.id)).toBe(false);
  });
});

describe("saveFamilyChanges reference integrity", () => {
  test("sends a reaction referencing the species by the same client id (no remap)", async () => {
    const speciesId = "11111111-1111-1111-1111-111111111111" as UUID;
    const family: Family = {
      ...frontendFamily,
      owner: user,
      isInDatabase: true,
      isModified: true,
      species: [
        {
          ...frontendSpecies,
          id: speciesId,
        },
      ],
      reactions: [
        {
          ...frontendReaction,
          id: "22222222-2222-2222-2222-222222222222" as UUID,
          reactants: [{ speciesId, coefficient: 1 }],
          products: [],
        },
      ],
      phases: [],
      mechanisms: [],
    };

    const patchSpy = vi
      .spyOn(axios, "patch")
      .mockResolvedValue(createMockData(apiFamily));
    vi.spyOn(axios, "get").mockResolvedValue(createMockData(apiFamily));

    await saveFamilyChanges(family);

    // The whole family is now saved in a single request to the families
    // endpoint. The reaction inside that payload must still reference the
    // species by the id we created it with — the backend honors client ids,
    // so no remapping is needed.
    const familyCall = patchSpy.mock.calls.find(([url]) =>
      String(url).includes("families"),
    );
    expect(familyCall).toBeDefined();
    const sentFamily = familyCall![1] as APIFamily;
    expect(sentFamily.reactions[0].reactants[0].speciesId).toBe(speciesId);
  });
});
