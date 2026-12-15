import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  Species,
} from "../src/types/chemistryModels";
import { afterEach, beforeAll, describe, expect, it, test } from "vitest";
import {
  addUploadedFamilyIdLocally,
  clearFamiliesLocally,
  cloneFamily,
  forgetEditorFamily,
} from "../src/helpers/localFamilies";
import { UUID } from "crypto";

const species: Species = {
  id: "111-222-333-444-555",
  name: "Test Species",
  description: null,
  familyId: "",
  attributes: {
    weight: {
      name: "weight",
      key: "weight",
      value: 1e-2,
    },
    "density [kg m3]": {
      name: "Density",
      key: "density [kg m3]",
      value: 1e-2,
    },
  },
};

const reaction: Reaction = {
  id: "111-222-333-444-555",
  name: "Test Reaction",
  description: null,
  type: "PHOTOLYSIS",
  reactants: [
    {
      speciesId: species.id,
      coefficient: 1,
    },
  ],
  products: [
    {
      speciesId: species.id,
      coefficient: 1,
    },
  ],
  attributes: {
    "attribute [mol]": {
      name: "Attribute",
      value: 1.0,
      key: "attribute [mol]",
    },
    "another attribute": {
      name: "another attribute",
      key: "another attribute",
      value: 1.0,
    },
  },
};

const phase: Phase = {
  id: "120948",
  name: "Test Phase",
  description: null,
  speciesIds: [species.id],
};

const mechanism: Mechanism = {
  id: "1423",
  name: "Test Mechanism",
  description: null,
  phaseIds: [phase.id],
  familyId: "1234",
  speciesIds: [species.id],
  reactionIds: [reaction.id],
};

const family: Family = {
  id: "1234",
  name: "Test Family",
  description: "Test Description",
  species: [species],
  phases: [phase],
  reactions: [reaction],
  mechanisms: [mechanism],
  owner: null,
  isPublic: false,
};

describe("cloneFamily", () => {
  it("Creates a copy of a family", () => {
    const result = cloneFamily(family);

    expect(result.name).toEqual(family.name);
    expect(result.description).toEqual(family.description);
    expect(result.id).not.toEqual(family.id);

    expect(result.species.at(0)?.name).toEqual(family.species.at(0)?.name);
    expect(result.species.at(0)?.id).not.toEqual(family.species.at(0)?.id);

    expect(result.phases.at(0)?.name).toEqual(family.phases.at(0)?.name);
    expect(result.phases.at(0)?.id).not.toEqual(family.phases.at(0)?.id);

    expect(result.reactions.at(0)?.name).toEqual(family.reactions.at(0)?.name);
    expect(result.reactions.at(0)?.id).not.toEqual(family.reactions.at(0)?.id);

    expect(result.mechanisms.at(0)?.name).toEqual(
      family.mechanisms.at(0)?.name,
    );
    expect(result.mechanisms.at(0)?.id).not.toEqual(
      family.mechanisms.at(0)?.id,
    );
  });

  it("Keeps the diffusion coefficients and densities of phase species", () => {
    const result = cloneFamily({
      ...family,
      phases: [
        {
          ...phase,
          diffusionCoefficients: { [species.id]: 1e-5 },
          densities: { [species.id]: 1800 },
        },
      ],
    });

    const clonedSpeciesId = result.species.at(0)!.id;
    expect(result.phases.at(0)?.diffusionCoefficients).toEqual({
      [clonedSpeciesId]: 1e-5,
    });
    expect(result.phases.at(0)?.densities).toEqual({
      [clonedSpeciesId]: 1800,
    });
  });

  it("Makes a clone of a public family private", () => {
    const result = cloneFamily({ ...family, isPublic: true });

    expect(result.isPublic).toBe(false);
  });
});

describe("localStorage family management", () => {
  afterEach(() => {
    localStorage.clear();
  });

  test("Can add uploaded family ids without dupes", () => {
    const testIds: Array<UUID> = [
      "41fef6ec-99dc-463b-8fec-cecc97366544",
      "41fef6ec-99dc-463b-8fec-cecc97366544", // Duplicate id which should not be added
      "f057f867-4963-471a-b1fb-18e7ef091a38",
      "6442d9fc-a475-438a-a449-85c8bb55db3c",
    ];

    for (const id of testIds) {
      addUploadedFamilyIdLocally(id);
    }

    expect(localStorage.getItem("uploadedFamilyIds")).toBeDefined();
    const familyIds = JSON.parse(localStorage.getItem("uploadedFamilyIds")!);

    const idCount = {};
    for (const id of familyIds) {
      expect(idCount[id]).not.toBeDefined(); // Checks for duplicate values
      idCount[id] = id;
    }
  });

  test("Family keys are cleared", () => {
    localStorage.setItem("localFamilies", "value");
    localStorage.setItem("uploadedFamilyIds", "value");

    expect(localStorage.getItem("localFamilies")).toBeTruthy();
    expect(localStorage.getItem("uploadedFamilyIds")).toBeTruthy();

    clearFamiliesLocally();
    expect(localStorage.getItem("localFamilies")).toBeFalsy();
    expect(localStorage.getItem("uploadedFamilyIds")).toBeFalsy();
  });
});

describe("forgetEditorFamily", () => {
  afterEach(() => localStorage.clear());

  const openInEditor = (id: string) => {
    localStorage.setItem(
      "activeEditorFamily",
      JSON.stringify({ id, name: "Deleted Family", mode: "editing" }),
    );
    localStorage.setItem("selectedEditorFamilyId", id);
    localStorage.setItem("selectedEditorMechanismId", "mechanism-id");
  };

  it("forgets the family that the editor opened", () => {
    openInEditor("family-a");
    forgetEditorFamily("family-a");
    expect(localStorage.getItem("activeEditorFamily")).toBeNull();
    expect(localStorage.getItem("selectedEditorFamilyId")).toBeNull();
    expect(localStorage.getItem("selectedEditorMechanismId")).toBeNull();
  });

  it("keeps the editor family when it is a different family", () => {
    openInEditor("family-b");
    forgetEditorFamily("family-a");
    expect(localStorage.getItem("activeEditorFamily")).toContain("family-b");
    expect(localStorage.getItem("selectedEditorFamilyId")).toBe("family-b");
    expect(localStorage.getItem("selectedEditorMechanismId")).toBe(
      "mechanism-id",
    );
  });
});
