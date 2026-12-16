import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  addReactionsToMechanism,
  removeReactionsFromMechanism,
  speciesLeavingWith,
  speciesOfReaction,
} from "../src/helpers/mechanismReactions";
import { Family, Mechanism, Reaction } from "../src/types/chemistryModels";

const id = (s: string) => s as UUID;

const reaction = (
  rid: string,
  reactants: string[],
  products: string[],
  phase?: string,
): Reaction => ({
  id: id(rid),
  name: "",
  description: null,
  type: "ARRHENIUS",
  reactants: reactants.map((s) => ({ speciesId: id(s), coefficient: 1 })),
  products: products.map((s) => ({ speciesId: id(s), coefficient: 1 })),
  gasPhaseId: phase ? id(phase) : undefined,
  attributes: {},
});

const family: Family = {
  id: id("fam"),
  name: "F",
  description: "",
  species: ["o3", "no", "no2", "o", "tracer"].map((s) => ({
    id: id(s),
    name: s.toUpperCase(),
    description: null,
  })),
  phases: [{ id: id("gas"), name: "gas", description: null, speciesIds: [] }],
  reactions: [
    reaction("r1", ["o3", "no"], ["no2"], "gas"),
    reaction("r2", ["no2"], ["no", "o"], "gas"),
  ],
  mechanisms: [],
};

const empty: Mechanism = {
  id: id("m"),
  name: "M",
  description: null,
  familyId: id("fam"),
  speciesIds: [],
  reactionIds: [],
  phaseIds: [],
};

describe("speciesOfReaction", () => {
  it("Gives the reactants, the products and the gas-phase species", () => {
    expect(
      speciesOfReaction({
        ...reaction("r", ["a"], ["b"]),
        gasPhaseSpeciesId: id("c"),
      }),
    ).toEqual(["a", "b", "c"]);
  });
});

describe("addReactionsToMechanism", () => {
  it("Adds the reactions with their species and phases, one time each", () => {
    const m = addReactionsToMechanism(empty, family, [id("r1"), id("r2")]);
    expect(m.reactionIds).toEqual(["r1", "r2"]);
    expect(m.speciesIds).toEqual(["o3", "no", "no2", "o"]);
    expect(m.phaseIds).toEqual(["gas"]);
  });
});

describe("removeReactionsFromMechanism", () => {
  const full = {
    ...addReactionsToMechanism(empty, family, [id("r1"), id("r2")]),
    speciesIds: [id("o3"), id("no"), id("no2"), id("o"), id("tracer")],
  };

  it("Removes only the species that no other reaction uses", () => {
    expect(speciesLeavingWith(full, family, [id("r2")])).toEqual(["o"]);
    const m = removeReactionsFromMechanism(full, family, [id("r2")]);
    expect(m.reactionIds).toEqual(["r1"]);
    expect(m.speciesIds).toEqual(["o3", "no", "no2", "tracer"]);
    expect(m.phaseIds).toEqual(["gas"]);
  });

  it("Keeps an extra species that no reaction uses", () => {
    const m = removeReactionsFromMechanism(full, family, [id("r1"), id("r2")]);
    expect(m.reactionIds).toEqual([]);
    expect(m.speciesIds).toEqual(["tracer"]);
  });
});
