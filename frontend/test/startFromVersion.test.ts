import { describe, expect, it } from "vitest";
import { UUID } from "crypto";
import {
  addVersionToFamily,
  duplicateMechanism,
  mechanismSubset,
  savePendingStartFrom,
  startFromMessage,
  takePendingStartFrom,
  mechanismDraft,
} from "../src/helpers/startFromVersion";
import { Family, Reaction, Species } from "../src/types/chemistryModels";

const uuid = (s: string) => s as UUID;

const species = (id: string, name: string, source?: string): Species => ({
  id: uuid(id),
  name,
  description: null,
  sourceObjectId: source ? uuid(source) : null,
});

const reaction = (
  id: string,
  reactants: string[],
  products: string[],
  rate: number,
  phase: string,
  source?: string,
): Reaction => ({
  id: uuid(id),
  name: "",
  description: null,
  type: "ARRHENIUS",
  gasPhaseId: uuid(phase),
  reactants: reactants.map((s) => ({ speciesId: uuid(s), coefficient: 1 })),
  products: products.map((s) => ({ speciesId: uuid(s), coefficient: 1 })),
  attributes: { A: { value: rate } },
  sourceObjectId: source ? uuid(source) : null,
});

// The live family: O3 + NO -> NO2 (rate 1) and NO2 -> NO + O (rate 2).
const live: Family = {
  id: uuid("fam"),
  name: "Live",
  description: "",
  isPublic: true,
  isInDatabase: true,
  species: [species("o3", "O3"), species("no", "NO"), species("no2", "NO2")],
  phases: [
    {
      id: uuid("gas"),
      name: "gas",
      description: null,
      speciesIds: [uuid("o3"), uuid("no"), uuid("no2")],
    },
  ],
  reactions: [
    reaction("r1", ["o3", "no"], ["no2"], 1, "gas"),
    reaction("r2", ["no2"], ["no"], 2, "gas"),
  ],
  mechanisms: [
    {
      id: uuid("m1"),
      name: "Main",
      description: null,
      familyId: uuid("fam"),
      speciesIds: [uuid("o3"), uuid("no"), uuid("no2")],
      reactionIds: [uuid("r1"), uuid("r2")],
      phaseIds: [uuid("gas")],
    },
  ],
};

// The frozen version. r1 is the same as the live r1. r2 had rate 3. The
// version also used O (no link, as in the legacy tags) and a reaction that the
// family no longer has.
const frozen: Family = {
  ...live,
  species: [
    species("fo3", "O3", "o3"),
    species("fno", "NO", "no"),
    species("fno2", "NO2"),
    species("fo", "O"),
    species("funused", "CO2"),
  ],
  phases: [
    {
      id: uuid("fgas"),
      name: "gas",
      description: null,
      speciesIds: [uuid("fo3"), uuid("fno"), uuid("fno2"), uuid("fo")],
      sourceObjectId: uuid("gas"),
    },
  ],
  reactions: [
    reaction("fr1", ["fo3", "fno"], ["fno2"], 1, "fgas", "r1"),
    reaction("fr2", ["fno2"], ["fno", "fo"], 3, "fgas", "r2"),
    reaction("fr3", ["fo", "fo"], ["fo3"], 4, "fgas"),
    reaction("fother", ["funused"], ["funused"], 5, "fgas"),
  ],
  mechanisms: [
    {
      id: uuid("fm"),
      name: "Main-2020",
      description: null,
      familyId: uuid("fam"),
      speciesIds: [uuid("fo3"), uuid("fno"), uuid("fno2"), uuid("fo")],
      reactionIds: [uuid("fr1"), uuid("fr2"), uuid("fr3")],
      phaseIds: [uuid("fgas")],
      verified: true,
      verifiedDate: "2020-01-01T00:00:00Z",
      sourceObjectId: uuid("m1"),
    },
  ],
};

describe("mechanismSubset", () => {
  it("Keeps only the mechanism and the items that it uses", () => {
    const subset = mechanismSubset(frozen, uuid("fm"));
    expect(subset.mechanisms.map((m) => m.id)).toEqual(["fm"]);
    expect(subset.species.map((s) => s.name)).toEqual(["O3", "NO", "NO2", "O"]);
    expect(subset.reactions.map((r) => r.id)).toEqual(["fr1", "fr2", "fr3"]);
    expect(subset.phases[0].speciesIds).toHaveLength(4);
  });

  it("Throws when the family does not have the mechanism", () => {
    expect(() => mechanismSubset(frozen, uuid("nothing"))).toThrow();
  });
});

describe("addVersionToFamily", () => {
  const result = addVersionToFamily(live, frozen, uuid("fm"), "Main-2020");
  const mechanism = result.family.mechanisms.find(
    (m) => m.id === result.mechanismId,
  )!;

  it("Adds an unverified mechanism with a new name", () => {
    expect(result.family.mechanisms).toHaveLength(2);
    expect(mechanism.name).toBe("Main-2020 (copy)");
    expect(mechanism.verified).toBe(false);
    expect(mechanism.verifiedDate).toBeNull();
    expect(mechanism.sourceObjectId).toBeNull();
  });

  it("Uses the linked species, matches unlinked species by name, and adds the rest", () => {
    expect(result.added.species).toBe(1);
    const o = result.family.species.find((s) => s.name === "O")!;
    expect(o.sourceObjectId).toBe("fo");
    expect(mechanism.speciesIds).toEqual(["o3", "no", "no2", o.id]);
    expect(result.family.species.map((s) => s.name)).not.toContain("CO2");
  });

  it("Uses the phase of the family and adds the new species to it", () => {
    expect(result.added.phases).toBe(0);
    expect(result.family.phases).toHaveLength(1);
    const o = result.family.species.find((s) => s.name === "O")!;
    expect(result.family.phases[0].speciesIds).toContain(o.id);
    expect(mechanism.phaseIds).toEqual(["gas"]);
  });

  it("Uses a linked reaction only when its values are the same", () => {
    // fr1 is the same as r1. fr2 has another rate and product. fr3 has no link.
    expect(result.added.reactions).toBe(2);
    expect(mechanism.reactionIds[0]).toBe("r1");
    const copied = result.family.reactions.find(
      (r) => r.id === mechanism.reactionIds[1],
    )!;
    expect(copied.id).not.toBe("r2");
    expect(copied.attributes.A.value).toBe(3);
    expect(copied.sourceObjectId).toBe("r2");
    expect(copied.gasPhaseId).toBe("gas");
    expect(copied.products.map((p) => p.speciesId)).toContain("no");
  });

  it("Does not change the live family or its mechanism", () => {
    expect(live.species).toHaveLength(3);
    expect(live.reactions).toHaveLength(2);
    expect(live.phases[0].speciesIds).toHaveLength(3);
    expect(result.family.reactions.find((r) => r.id === "r2")).toEqual(
      live.reactions[1],
    );
  });

  it("Uses the items of an earlier copy on a second copy", () => {
    const again = addVersionToFamily(
      result.family,
      frozen,
      uuid("fm"),
      "Main-2020",
    );
    expect(again.added).toEqual({ species: 0, phases: 0, reactions: 1 });
    const second = again.family.mechanisms.find(
      (m) => m.id === again.mechanismId,
    )!;
    expect(second.name).toBe("Main-2020 (copy) (2)");
    // fr2 has a link, so the second copy finds the reaction of the first copy.
    expect(second.reactionIds.slice(0, 2)).toEqual(
      mechanism.reactionIds.slice(0, 2),
    );
  });
});

describe("mechanismDraft", () => {
  it("Makes a draft with only the mechanism, with new IDs", () => {
    const draft = mechanismDraft(frozen, uuid("fm"), "Main-2020");
    expect(draft.name).toBe("Main-2020 (Draft)");
    expect(draft.id).not.toBe(frozen.id);
    expect(draft.isInDatabase).toBe(false);
    expect(draft.mechanisms).toHaveLength(1);
    expect(draft.mechanisms[0].verified).toBe(false);
    expect(draft.species).toHaveLength(4);
    expect(draft.reactions).toHaveLength(3);
    const ids = new Set(draft.species.map((s) => s.id));
    for (const r of draft.reactions) {
      for (const c of [...r.reactants, ...r.products]) {
        expect(ids.has(c.speciesId)).toBe(true);
      }
    }
  });
});

describe("duplicateMechanism", () => {
  it("Adds an unverified copy that uses the same items", () => {
    const verifiedLive: Family = {
      ...live,
      mechanisms: [{ ...live.mechanisms[0], verified: true }],
    };
    const result = duplicateMechanism(verifiedLive, uuid("m1"));
    const copy = result.family.mechanisms[0];
    expect(copy.id).toBe(result.mechanismId);
    expect(copy.name).toBe("Main (copy)");
    expect(copy.verified).toBe(false);
    expect(copy.reactionIds).toEqual(live.mechanisms[0].reactionIds);
    expect(result.family.reactions).toBe(live.reactions);
    expect(result.family.mechanisms).toHaveLength(2);
  });
});

describe("startFromMessage", () => {
  it("Names the added items", () => {
    expect(startFromMessage("M", { species: 1, phases: 0, reactions: 2 })).toBe(
      'Added the mechanism "M". The family did not have 1 species, 2 reactions of the verified version, so they are added.',
    );
  });

  it("Says when nothing is added", () => {
    expect(startFromMessage("M", { species: 0, phases: 0, reactions: 0 })).toBe(
      'Added the mechanism "M". It uses only items that the family already has.',
    );
  });
});

describe("pending copy", () => {
  const value = {
    familyId: "fam",
    frozen,
    frozenMechanismId: uuid("fm"),
    versionName: "Main-2020",
  };

  it("Gives the copy only once, and only to its family", () => {
    savePendingStartFrom(value);
    expect(takePendingStartFrom({ ...live, id: uuid("other") })).toBeNull();
    expect(takePendingStartFrom(live)).toBeNull();
    savePendingStartFrom(value);
    expect(takePendingStartFrom(live)).toBe(value);
    expect(takePendingStartFrom(live)).toBeNull();
  });

  it("Waits while the editor still shows the frozen family", () => {
    savePendingStartFrom(value);
    expect(takePendingStartFrom(frozen)).toBeNull();
    expect(takePendingStartFrom(live)).toBe(value);
  });
});
