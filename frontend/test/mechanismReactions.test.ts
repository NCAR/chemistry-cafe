import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  addReactionsToMechanism,
  editableMechanisms,
  removeReactionsFromMechanism,
  setReactionMechanisms,
  speciesLeavingWith,
  speciesOfReaction,
} from "../src/helpers/mechanismReactions";
import {
  Family,
  Mechanism,
  Reaction,
  VerifiedMechanismVersion,
} from "../src/types/chemistryModels";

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

describe("setReactionMechanisms", () => {
  // "a" has r1 and r2. "b" has nothing. "frozen" is a verified copy with r1.
  const a: Mechanism = {
    ...empty,
    id: id("a"),
    reactionIds: [id("r1"), id("r2")],
    speciesIds: [id("o3"), id("no"), id("no2"), id("o")],
    phaseIds: [id("gas")],
  };
  const b: Mechanism = { ...empty, id: id("b") };
  const frozen: Mechanism = { ...a, id: id("frozen") };
  const withMechanisms: Family = {
    ...family,
    mechanisms: [a, b, frozen],
    verifiedVersions: [
      { mechanismId: id("frozen") } as VerifiedMechanismVersion,
    ],
  };

  it("Leaves out the frozen copies of the editable mechanisms", () => {
    expect(editableMechanisms(withMechanisms).map((m) => m.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("Adds the reaction with its species and phase, and removes it with its unused species", () => {
    const result = setReactionMechanisms(withMechanisms, id("r2"), [id("b")]);
    const [newA, newB, newFrozen] = result.mechanisms;
    expect(newA.reactionIds).toEqual(["r1"]);
    // O leaves with r2. NO stays, because r1 uses it.
    expect(newA.speciesIds).toEqual(["o3", "no", "no2"]);
    expect(newB.reactionIds).toEqual(["r2"]);
    expect(newB.speciesIds).toEqual(["no2", "no", "o"]);
    expect(newB.phaseIds).toEqual(["gas"]);
    expect(newFrozen).toBe(frozen);
  });

  it("Does not change a mechanism that keeps its membership", () => {
    const result = setReactionMechanisms(withMechanisms, id("r1"), [id("a")]);
    expect(result.mechanisms[0]).toBe(a);
    expect(result.mechanisms[1]).toBe(b);
  });
});
