import { describe, expect, it } from "vitest";
import { Family, Mechanism, Phase } from "../src/types/chemistryModels";
import { validateFamily } from "../src/helpers/validationIssues";

// The reaction names the gas phase, but the phase is not a phase of the
// mechanism. The check still uses the name of the phase.
const mechanism: Mechanism = {
  id: "mechanism-id",
  name: "Test Mechanism",
  description: null,
  familyId: "family-id",
  speciesIds: ["species-a", "species-b"],
  reactionIds: ["reaction-id"],
  phaseIds: [],
};

const species = [
  { id: "species-a", name: "A", description: null, attributes: {} },
  { id: "species-b", name: "B", description: null, attributes: {} },
];

const reactions = [
  {
    id: "reaction-id",
    name: "",
    description: null,
    type: "ARRHENIUS",
    gasPhaseId: "phase-gas",
    attributes: {},
    reactants: [{ speciesId: "species-a", coefficient: 1 }],
    products: [{ speciesId: "species-b", coefficient: 1 }],
  },
] as Family["reactions"];

const familyWithPhase = (phase: Phase): Family => ({
  id: "family-id",
  name: "Test Family",
  description: "",
  owner: { id: "owner-id", username: "Owner", role: "admin" },
  isInDatabase: true,
  isPublic: false,
  mechanisms: [mechanism],
  species,
  phases: [phase],
  reactions,
});

const messages = async (family: Family) =>
  (await validateFamily(family)).map((issue) => issue.message).join("\n");

describe("validateFamily cache", () => {
  it("checks a mechanism again when the gas phase of a reaction changes", async () => {
    const gas: Phase = {
      id: "phase-gas",
      name: "gas",
      description: null,
      speciesIds: ["species-a", "species-b"],
    };
    expect(await messages(familyWithPhase(gas))).toContain(
      "Unknown phase 'gas'",
    );

    // A rename makes a new phase object. The mechanism and the reactions
    // are the same objects.
    const renamed = await messages(familyWithPhase({ ...gas, name: "air" }));
    expect(renamed).toContain("Unknown phase 'air'");
    expect(renamed).not.toContain("'gas'");
  });
});
