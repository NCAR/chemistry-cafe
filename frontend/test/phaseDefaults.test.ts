import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  addToDefaultPhase,
  defaultPhaseOf,
  newSpeciesNamed,
  replaceSpeciesName,
  unknownSpeciesOf,
} from "../src/helpers/phaseDefaults";
import {
  addSpeciesByName,
  applySpeciesRowUpdate,
} from "../src/helpers/editorHelpers";
import { Family, Phase } from "../src/types/chemistryModels";

const phase = (id: string, name: string, speciesIds: string[] = []): Phase => ({
  id: id as UUID,
  name,
  description: null,
  speciesIds: speciesIds as UUID[],
});

const family = (phases: Phase[]): Family => ({
  id: "fam" as UUID,
  name: "F",
  description: "",
  species: [{ id: "o3" as UUID, name: "O3", description: null }],
  reactions: [],
  phases,
  mechanisms: [],
});

describe("defaultPhaseOf", () => {
  it("Gives the only phase of the family", () => {
    expect(defaultPhaseOf(family([phase("p", "anything")]))?.id).toBe("p");
  });

  it("Gives the phase named gas when the family has more phases", () => {
    const f = family([phase("a", "aqueous"), phase("g", " Gas ")]);
    expect(defaultPhaseOf(f)?.id).toBe("g");
  });

  it("Gives nothing when no phase is the gas phase", () => {
    expect(
      defaultPhaseOf(family([phase("a", "aqueous"), phase("o", "organic")])),
    ).toBeUndefined();
    expect(defaultPhaseOf(family([]))).toBeUndefined();
  });
});

describe("addToDefaultPhase", () => {
  it("Adds only the species that the phase does not have", () => {
    const f = addToDefaultPhase(family([phase("g", "gas", ["o3"])]), [
      "o3" as UUID,
      "no" as UUID,
    ]);
    expect(f.phases[0].speciesIds).toEqual(["o3", "no"]);
  });

  it("Does not change a family with no gas phase", () => {
    const f = family([phase("a", "aqueous"), phase("o", "organic")]);
    expect(addToDefaultPhase(f, ["no" as UUID])).toBe(f);
  });
});

describe("new species from the Species tab", () => {
  it("Puts a new species in the gas phase, but not an edited species", () => {
    const f = family([phase("g", "gas")]);
    const added = applySpeciesRowUpdate(f, {
      id: "no" as UUID,
      name: "NO",
      description: null,
    });
    expect(added.phases[0].speciesIds).toEqual(["no"]);
    const edited = applySpeciesRowUpdate(f, {
      id: "o3" as UUID,
      name: "Ozone",
      description: null,
    });
    expect(edited.phases[0].speciesIds).toEqual([]);
  });

  it("Puts a pasted list of species in the gas phase", () => {
    const result = addSpeciesByName(family([phase("g", "gas")]), "NO NO2 O3");
    expect(result.added).toEqual(["NO", "NO2"]);
    const names = result.family.phases[0].speciesIds.map(
      (id) => result.family.species.find((s) => s.id === id)?.name,
    );
    expect(names).toEqual(["NO", "NO2"]);
  });
});

describe("unknownSpeciesOf", () => {
  it("Reads the unknown names and the suggestions, one time each", () => {
    expect(
      unknownSpeciesOf([
        "Unknown species: NO3",
        "Unknown species: oh (did you mean OH?)",
        "Unknown species: NO3",
        "This reaction type has only one reactant",
      ]),
    ).toEqual([
      { name: "NO3", suggestion: undefined },
      { name: "oh", suggestion: "OH" },
    ]);
  });
});

describe("newSpeciesNamed", () => {
  it("Makes M a third body", () => {
    expect(newSpeciesNamed("M").isThirdBody).toBe(true);
    expect(newSpeciesNamed("NO3").isThirdBody).toBeUndefined();
  });
});

describe("replaceSpeciesName", () => {
  it("Changes whole terms and keeps the coefficients", () => {
    expect(replaceSpeciesName("2 no2 + no -> no2", "no2", "NO2")).toBe(
      "2 NO2 + no -> NO2",
    );
    expect(replaceSpeciesName("3*oh + X -> Y | oh", "oh", "OH")).toBe(
      "3*OH + X -> Y | OH",
    );
  });

  it("Changes a name that starts with a digit", () => {
    expect(
      replaceSpeciesName("1-Butene + OH -> P", "1-Butene", "1-butene"),
    ).toBe("1-butene + OH -> P");
  });
});
