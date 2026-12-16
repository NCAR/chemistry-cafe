import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  compareMechanisms,
  countByStatus,
  matchItems,
} from "../src/helpers/mechanismCompare";
import { defaultRateUnitsByType } from "../src/helpers/rateUnits";
import { Family, Reaction, Species } from "../src/types/chemistryModels";

const id = (s: string) => s as UUID;

const species = (sid: string, name: string, source?: string): Species => ({
  id: id(sid),
  name,
  description: null,
  sourceObjectId: source ? id(source) : null,
});

const reaction = (
  rid: string,
  reactants: string[],
  products: string[],
  rate: number,
  options: { source?: string; name?: string; phase?: string } = {},
): Reaction => ({
  id: id(rid),
  name: options.name ?? "",
  description: null,
  type: "ARRHENIUS",
  gasPhaseId: id(options.phase ?? "gas"),
  reactants: reactants.map((s) => ({ speciesId: id(s), coefficient: 1 })),
  products: products.map((s) => ({ speciesId: id(s), coefficient: 1 })),
  attributes: { A: { value: rate } },
  sourceObjectId: options.source ? id(options.source) : null,
});

const mechanism = (
  mid: string,
  reactionIds: string[],
  speciesIds: string[],
) => ({
  id: id(mid),
  name: mid,
  description: null,
  familyId: id("fam"),
  reactionIds: reactionIds.map(id),
  speciesIds: speciesIds.map(id),
  phaseIds: [id("gas")],
});

// The live family. "full" has r1 and r2. "small" has only r1.
const live: Family = {
  id: id("fam"),
  name: "Live",
  description: "",
  species: [
    species("o3", "O3"),
    species("no", "NO"),
    species("no2", "NO2"),
    species("o", "O"),
  ],
  phases: [
    {
      id: id("gas"),
      name: "gas",
      description: null,
      speciesIds: ["o3", "no", "no2", "o"].map(id),
    },
  ],
  reactions: [
    reaction("r1", ["o3", "no"], ["no2"], 1),
    reaction("r2", ["no2"], ["no", "o"], 2),
    reaction("r3", ["o", "o"], ["o3"], 4),
  ],
  mechanisms: [
    mechanism("full", ["r1", "r2", "r3"], ["o3", "no", "no2", "o"]),
    mechanism("small", ["r1"], ["o3", "no", "no2"]),
  ],
};

// A frozen version of "full". fr1 is the same as r1. fr2 had another rate.
// fr3 and fo have no link, as in the legacy tags.
const frozen: Family = {
  ...live,
  species: [
    species("fo3", "O3", "o3"),
    species("fno", "NO", "no"),
    species("fno2", "NO2", "no2"),
    species("fo", "O"),
  ],
  phases: [
    {
      id: id("fgas"),
      name: "gas",
      description: null,
      speciesIds: ["fo3", "fno", "fno2", "fo"].map(id),
      sourceObjectId: id("gas"),
    },
  ],
  reactions: [
    reaction("fr1", ["fo3", "fno"], ["fno2"], 1, {
      source: "r1",
      phase: "fgas",
    }),
    reaction("fr2", ["fno2"], ["fno", "fo"], 3, {
      source: "r2",
      phase: "fgas",
    }),
    reaction("fr3", ["fo", "fo"], ["fo3"], 4, { phase: "fgas" }),
  ],
  mechanisms: [
    {
      ...mechanism(
        "frozen",
        ["fr1", "fr2", "fr3"],
        ["fo3", "fno", "fno2", "fo"],
      ),
      phaseIds: [id("fgas")],
    },
  ],
};

const statuses = (items: Array<{ label: string; status: string }>) =>
  Object.fromEntries(items.map((i) => [i.label, i.status]));

describe("matchItems", () => {
  it("Uses each step only for the items that earlier steps did not pair", () => {
    const pairs = matchItems(
      ["a1", "a2", "a3"],
      ["b2", "b1", "b4"],
      [(x) => x.slice(1)],
    );
    expect(pairs).toEqual([
      ["a1", "b1"],
      ["a2", "b2"],
      ["a3", undefined],
      [undefined, "b4"],
    ]);
  });
});

describe("compareMechanisms", () => {
  it("Compares two live mechanisms of the family", () => {
    const result = compareMechanisms(
      { family: live, mechanismId: id("full") },
      { family: live, mechanismId: id("small") },
    );
    expect(statuses(result.reactions)).toEqual({
      "O3 + NO -> NO2": "same",
      "NO2 -> NO + O": "onlyA",
      "O + O -> O3": "onlyA",
    });
    expect(statuses(result.species)).toEqual({
      O3: "same",
      NO: "same",
      NO2: "same",
      O: "onlyA",
    });
    // The phase has O only in "full".
    expect(result.phases[0].status).toBe("changed");
  });

  it("Matches a verified version to the live mechanism by link, by name, and by equation", () => {
    const result = compareMechanisms(
      { family: frozen, mechanismId: id("frozen") },
      { family: live, mechanismId: id("full") },
    );
    // O has no link, so it matches by name.
    expect(statuses(result.species)).toEqual({
      O3: "same",
      NO: "same",
      NO2: "same",
      O: "same",
    });
    expect(result.phases.map((p) => p.status)).toEqual(["same"]);
    // fr3 has no link, so it matches r3 by its equation.
    expect(statuses(result.reactions)).toEqual({
      "O3 + NO -> NO2": "same",
      "NO2 -> NO + O": "changed",
      "O + O -> O3": "same",
    });
  });

  it("Gives the changed rate parameter in the display units of the user", () => {
    const result = compareMechanisms(
      { family: frozen, mechanismId: id("frozen") },
      { family: live, mechanismId: id("full") },
      { rateUnits: { ...defaultRateUnitsByType, ARRHENIUS: "SI" } },
    );
    const changed = result.reactions.find((r) => r.status === "changed")!;
    expect(changed.changes).toEqual([{ field: "A", a: "3 s-1", b: "2 s-1" }]);
  });

  it("Matches names in another case only with the option", () => {
    const lower: Family = {
      ...frozen,
      species: frozen.species.map((s) =>
        s.id === "fo" ? { ...s, name: "o" } : s,
      ),
    };
    const exact = compareMechanisms(
      { family: lower, mechanismId: id("frozen") },
      { family: live, mechanismId: id("full") },
    );
    expect(statuses(exact.species)).toMatchObject({ o: "onlyA", O: "onlyB" });

    const ignoreCase = compareMechanisms(
      { family: lower, mechanismId: id("frozen") },
      { family: live, mechanismId: id("full") },
      { ignoreCase: true },
    );
    const o = ignoreCase.species.find((s) => s.label === "o")!;
    expect(o.status).toBe("changed");
    expect(o.changes).toEqual([{ field: "name", a: "o", b: "O" }]);
    // The reaction with O also matches by its equation.
    expect(
      ignoreCase.reactions.find((r) => r.label === "o + o -> O3")?.status,
    ).toBe("changed");
  });

  it("Matches reactions with the same equation by their names", () => {
    const branches: Family = {
      ...live,
      reactions: [
        reaction("x1", ["no2"], ["no"], 1, { name: "first" }),
        reaction("x2", ["no2"], ["no"], 2, { name: "second" }),
      ],
      mechanisms: [mechanism("m", ["x1", "x2"], ["no", "no2"])],
    };
    const swapped: Family = {
      ...branches,
      reactions: [
        reaction("y2", ["no2"], ["no"], 5, { name: "second" }),
        reaction("y1", ["no2"], ["no"], 1, { name: "first" }),
      ],
      mechanisms: [mechanism("m", ["y2", "y1"], ["no", "no2"])],
    };
    const result = compareMechanisms(
      { family: branches, mechanismId: id("m") },
      { family: swapped, mechanismId: id("m") },
    );
    expect(statuses(result.reactions)).toEqual({
      "NO2 -> NO (first)": "same",
      "NO2 -> NO (second)": "changed",
    });
  });

  it("Counts the items of each status", () => {
    const result = compareMechanisms(
      { family: live, mechanismId: id("full") },
      { family: live, mechanismId: id("small") },
    );
    expect(countByStatus(result.reactions)).toEqual({
      onlyA: 2,
      onlyB: 0,
      changed: 0,
      same: 1,
    });
  });
});
