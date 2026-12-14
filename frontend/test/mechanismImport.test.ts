import { describe, expect, it } from "vitest";
import { deserializeMechanism } from "../src/helpers/musicaAdapter";
import {
  familyFromImportedMechanism,
  mergeMechanismIntoFamily,
  planMechanismImport,
} from "../src/helpers/mechanismImport";
import { Family } from "../src/types/chemistryModels";

/** A family with A, B and C, the reaction A -> B, and the mechanism "Base". */
const makeTarget = (): Family => {
  const family = deserializeMechanism({
    version: "1.0.0",
    name: "Base",
    species: [{ name: "A" }, { name: "B" }, { name: "C" }],
    phases: [
      {
        name: "gas",
        species: [{ name: "A" }, { name: "B" }, { name: "C" }],
      },
    ],
    reactions: [
      {
        type: "ARRHENIUS",
        name: "R1",
        A: 1,
        "gas phase": "gas",
        reactants: [{ name: "A" }],
        products: [{ name: "B" }],
      },
    ],
  });
  return {
    ...family,
    name: "Target",
    species: family.species.map((s) =>
      s.name === "A" ? { ...s, description: "kept" } : s,
    ),
  };
};

/** A file with A and D, the reaction R1 (A -> B) with A = 5, and R2 (A -> D). */
const imported = (name = "Imported") =>
  deserializeMechanism({
    version: "1.0.0",
    name,
    species: [
      { name: "A", "molecular weight [kg mol-1]": 0.5 },
      { name: "B" },
      { name: "D" },
    ],
    phases: [
      {
        name: "gas",
        species: [{ name: "A" }, { name: "B" }, { name: "D" }],
      },
    ],
    reactions: [
      {
        type: "ARRHENIUS",
        name: "R1",
        A: 5,
        "gas phase": "gas",
        reactants: [{ name: "A" }],
        products: [{ name: "B" }],
      },
      {
        type: "ARRHENIUS",
        name: "R2",
        A: 2,
        "gas phase": "gas",
        reactants: [{ name: "A" }],
        products: [{ name: "D" }],
      },
    ],
  });

const byName = <T extends { name: string }>(items: T[], name: string) =>
  items.find((i) => i.name === name)!;

describe("planMechanismImport", () => {
  it("counts the new items and the items that the family has", () => {
    const plan = planMechanismImport(makeTarget(), imported(), "reuse", ["D"]);

    expect(plan.mechanismName).toBe("Imported");
    expect(plan.counts).toEqual({
      species: { new: 1, existing: 2 },
      reactions: { new: 1, existing: 1 },
      phases: { new: 0, existing: 1 },
    });
    expect(plan.rows.find((r) => r.name === "A")).toMatchObject({
      result: "existing",
      note: "Already in Target",
    });
    expect(plan.rows.find((r) => r.name === "D")?.note).toMatch(
      /does not define it/,
    );
  });

  it("marks the matches as replaced in the replace mode", () => {
    const plan = planMechanismImport(makeTarget(), imported(), "replace");
    expect(plan.rows.find((r) => r.name === "R1")?.result).toBe("replaced");
    // A phase is never replaced.
    expect(plan.rows.find((r) => r.kind === "Phase")?.result).toBe("existing");
  });

  it("gives a new name when the family has a mechanism with the same name", () => {
    const plan = planMechanismImport(makeTarget(), imported("Base"), "reuse");
    expect(plan.mechanismName).toBe("Base (2)");
    expect(plan.rows[0].note).toMatch(/already has a mechanism named "Base"/);
  });

  it("shows every item as new for a new family", () => {
    const plan = planMechanismImport(null, imported(), "reuse");
    expect(plan.counts.species).toEqual({ new: 3, existing: 0 });
    expect(plan.rows.every((r) => r.result === "new")).toBe(true);
  });
});

describe("mergeMechanismIntoFamily", () => {
  it("uses the items of the family and adds the new ones", () => {
    const target = makeTarget();
    const { family, mechanismId } = mergeMechanismIntoFamily(
      target,
      imported(),
      "reuse",
    );

    expect(family.species.map((s) => s.name)).toEqual(["A", "B", "C", "D"]);
    expect(byName(family.species, "A").description).toBe("kept");
    expect(byName(family.species, "A").molecularWeight).toBeUndefined();
    expect(family.reactions.map((r) => r.name)).toEqual(["R1", "R2"]);
    expect(byName(family.reactions, "R1").attributes.A.value).toBe(1);
    expect(family.phases).toHaveLength(1);
    expect(family.phases[0].speciesIds).toHaveLength(4);

    const mechanism = family.mechanisms[0];
    expect(mechanism.id).toBe(mechanismId);
    expect(mechanism.name).toBe("Imported");
    expect(mechanism.familyId).toBe(target.id);
    expect(family.mechanisms).toHaveLength(2);

    // The mechanism refers to the items of the family.
    const ids = new Set(family.species.map((s) => s.id));
    expect(mechanism.speciesIds.every((id) => ids.has(id))).toBe(true);
    expect(mechanism.speciesIds).toContain(byName(target.species, "A").id);
    const r2 = byName(family.reactions, "R2");
    expect(mechanism.reactionIds).toContain(r2.id);
    expect(r2.gasPhaseId).toBe(family.phases[0].id);
    expect(r2.products[0].speciesId).toBe(byName(family.species, "D").id);

    // The target does not change.
    expect(target.species).toHaveLength(3);
    expect(target.mechanisms).toHaveLength(1);
  });

  it("replaces the matches and keeps their IDs in the replace mode", () => {
    const target = makeTarget();
    const { family } = mergeMechanismIntoFamily(target, imported(), "replace");

    const a = byName(family.species, "A");
    expect(a.id).toBe(byName(target.species, "A").id);
    expect(a.molecularWeight).toBe(0.5);
    const r1 = byName(family.reactions, "R1");
    expect(r1.id).toBe(byName(target.reactions, "R1").id);
    expect(r1.attributes.A.value).toBe(5);
    expect(r1.reactants[0].speciesId).toBe(a.id);
    // C is not in the file, so it stays.
    expect(byName(family.species, "C")).toBeTruthy();
  });

  it("keeps the fields that the file does not have in the replace mode", () => {
    const base = makeTarget();
    const target: Family = {
      ...base,
      species: base.species.map((s) =>
        s.name === "A" ? { ...s, sourceObjectId: base.id } : s,
      ),
      reactions: base.reactions.map((r) => ({
        ...r,
        description: "a reaction",
        reactionGroupId: base.id,
      })),
    };
    const { family } = mergeMechanismIntoFamily(target, imported(), "replace");

    const a = byName(family.species, "A");
    expect(a.description).toBe("kept");
    expect(a.sourceObjectId).toBe(base.id);
    const r1 = byName(family.reactions, "R1");
    expect(r1.description).toBe("a reaction");
    expect(r1.reactionGroupId).toBe(base.id);
    expect(r1.attributes.A.value).toBe(5);
  });

  it("gives each ID one time when the file repeats a species", () => {
    const file = imported();
    const a = byName(file.species, "A");
    const repeated: Family = {
      ...file,
      species: [...file.species, { ...a, id: crypto.randomUUID() }],
    };
    repeated.mechanisms = [
      {
        ...file.mechanisms[0],
        speciesIds: repeated.species.map((s) => s.id),
      },
    ];
    const { family, mechanismId } = mergeMechanismIntoFamily(
      makeTarget(),
      repeated,
      "reuse",
    );
    const mechanism = family.mechanisms.find((m) => m.id === mechanismId)!;
    expect(mechanism.speciesIds).toHaveLength(
      new Set(mechanism.speciesIds).size,
    );
    expect(mechanism.speciesIds).toHaveLength(3);
  });
});

describe("familyFromImportedMechanism", () => {
  it("names the new family", () => {
    const family = familyFromImportedMechanism(imported(), "  My family ");
    expect(family.name).toBe("My family");
    expect(family.mechanisms[0].name).toBe("Imported");
    expect(familyFromImportedMechanism(imported(), "").name).toBe("Imported");
  });
});
