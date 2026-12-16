import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { ReactionEditorModal } from "../src/components/modals/ReactionEditorModal";
import { AuthProvider } from "../src/components/AuthContext";
import { UserPreferencesProvider } from "../src/components/UserPreferencesContext";
import { Family, Reaction } from "../src/types/chemistryModels";
import { rateUnitLabel, roundDisplayValue } from "../src/helpers/rateUnits";
import {
  AVOGADRO_CONSTANT,
  BOLTZMANN_CONSTANT,
} from "../src/helpers/constants";

vi.mock("axios");

const family: Family = {
  id: "111-111-111-111-111",
  name: "Test Family",
  description: "",
  owner: null,
  mechanisms: [],
  species: [
    {
      id: "111-111-111-111-001",
      name: "OH",
      description: null,
      familyId: "111-111-111-111-111",
    },
    {
      id: "111-111-111-111-002",
      name: "NO2",
      description: null,
      familyId: "111-111-111-111-111",
    },
  ],
  reactions: [],
  phases: [],
};

const twoReactants = [
  { speciesId: "111-111-111-111-001" as const, coefficient: 1 },
  { speciesId: "111-111-111-111-002" as const, coefficient: 1 },
];

// 1 m3 mol-1 s-1 in cm3 molecule-1 s-1
const secondOrderFactor = 1e6 / AVOGADRO_CONSTANT;

function makeReaction(
  type: Reaction["type"],
  attributes: Reaction["attributes"],
): Reaction {
  return {
    id: "222-222-222-222-222",
    name: "Test Reaction",
    description: null,
    type,
    reactants: twoReactants,
    products: [],
    attributes,
  };
}

// Like ReactionsView, the test mounts the editor without a reaction and then
// selects one.
function renderEditor(
  reaction: Reaction,
  onUpdate = vi.fn(),
  testFamily = family,
) {
  const editor = (selected?: Reaction) => (
    <AuthProvider>
      <UserPreferencesProvider>
        <ReactionEditorModal
          open
          onClose={() => {}}
          onUpdate={onUpdate}
          reaction={selected}
          family={testFamily}
        />
      </UserPreferencesProvider>
    </AuthProvider>
  );
  const { rerender } = render(editor());
  rerender(editor(reaction));
  return onUpdate;
}

describe("ReactionEditorModal rate parameter units", () => {
  beforeEach(() => {
    // No user is logged in.
    vi.spyOn(axios, "get").mockRejectedValue(new Error("401"));
  });

  afterEach(() => {
    localStorage.clear();
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps all reactants of a reaction with many reactants", () => {
    const onUpdate = renderEditor(
      makeReaction("ARRHENIUS", { A: { value: 1 } }),
    );
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate.mock.calls[0][0].reactants).toEqual(twoReactants);
  });

  it("shows the gas phase field when the family has no phases", () => {
    renderEditor(makeReaction("ARRHENIUS", {}));

    const field = screen.getByTestId("reaction-gas-phase-select");
    expect(field.querySelector(".Mui-disabled")).toBeTruthy();
    expect(field).toHaveTextContent("This family has no phases.");
  });

  it("shows Ea with C in parentheses, and stores only the edited Ea", () => {
    const onUpdate = renderEditor(
      makeReaction("ARRHENIUS", { A: { value: 1 }, C: { value: -500 } }),
    );
    const ea = screen.getByLabelText("Ea") as HTMLInputElement;
    expect(Number(ea.value)).toBeCloseTo(500 * BOLTZMANN_CONSTANT, 30);
    expect(screen.getByText("(C = -500 K)")).toBeTruthy();

    fireEvent.change(ea, { target: { value: "1e-20" } });
    expect(screen.getByText("(C = -724.297 K)")).toBeTruthy();
    fireEvent.click(screen.getByTestId("save-reaction-changes"));

    const saved: Reaction = onUpdate.mock.calls[0][0];
    expect(saved.attributes.Ea.value).toBe(1e-20);
    expect(saved.attributes.C).toBeUndefined();
    expect(saved.attributes.A.value).toBe(1);
  });

  it("shows molecule units by default and saves the SI value", () => {
    const onUpdate = renderEditor(
      makeReaction("TROE", { k0A: { value: 1 }, kinfA: { value: 1 } }),
    );
    // The unit is at the end of the field, and the SI value is in a tooltip.
    const unitOf = (input: HTMLElement) =>
      input.parentElement!.querySelector(".MuiInputAdornment-root")!
        .textContent;
    const kinf = screen.getByLabelText("kinf A") as HTMLInputElement;
    expect(Number(kinf.value)).toBe(roundDisplayValue(secondOrderFactor));
    expect(unitOf(kinf)).toBe(rateUnitLabel("Molecule", 2));
    expect(screen.getByLabelText("Stored as 1 m3 mol-1 s-1")).toBeTruthy();

    const k0 = screen.getByLabelText("k0 A") as HTMLInputElement;
    expect(unitOf(k0)).toBe(rateUnitLabel("Molecule", 3));
    fireEvent.change(k0, { target: { value: "1.8e-30" } });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));

    const saved: Reaction = onUpdate.mock.calls[0][0];
    expect(saved.attributes.k0A.value as number).toBeCloseTo(
      1.8e-30 / secondOrderFactor ** 2,
      5,
    );
    // An unchanged parameter keeps its exact stored value.
    expect(saved.attributes.kinfA.value).toBe(1);
  });

  it("applies a typed equation and does not save one with unknown species", () => {
    const onUpdate = renderEditor(
      makeReaction("ARRHENIUS", { A: { value: 1 } }),
    );
    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    expect(equation.value).toBe("OH + NO2 ->");

    // An unknown species shows an error, and the save stops.
    fireEvent.change(equation, { target: { value: "OH + NO3 -> NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(screen.getByText("Unknown species: NO3")).toBeTruthy();
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate).not.toHaveBeenCalled();

    // A valid equation that is not applied yet is part of the save.
    fireEvent.change(equation, { target: { value: "2 NO2 -> OH" } });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    const saved: Reaction = onUpdate.mock.calls[0][0];
    expect(saved.reactants).toEqual([
      { speciesId: "111-111-111-111-002", coefficient: 2 },
    ]);
    expect(saved.products).toEqual([
      { speciesId: "111-111-111-111-001", coefficient: 1 },
    ]);
  });

  it("puts a new reaction in the gas phase and adds species from outside the phase on save", () => {
    const gasPhaseId = "333-333-333-333-001";
    const aerosolPhaseId = "333-333-333-333-002";
    const familyWithPhases: Family = {
      ...family,
      phases: [
        {
          id: gasPhaseId,
          name: "Gas",
          description: null,
          speciesIds: [family.species[0].id],
        },
        {
          id: aerosolPhaseId,
          name: "Aerosol",
          description: null,
          speciesIds: [family.species[1].id],
        },
      ],
    };
    const onUpdate = renderEditor(
      {
        ...makeReaction("ARRHENIUS", { A: { value: 1 } }),
        reactants: [],
        products: [],
      },
      vi.fn(),
      familyWithPhases,
    );

    // The reaction is in the gas phase, and each species is a choice.
    expect(
      screen
        .getByTestId("reaction-gas-phase-select")
        .querySelector(".MuiSelect-select"),
    ).toHaveTextContent("Gas");
    fireEvent.click(screen.getByLabelText("select-reaction-species"));
    expect(screen.getByRole("option", { name: "OH" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "NO2" })).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });

    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    fireEvent.change(equation, { target: { value: "OH -> NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ gasPhaseId }),
      [{ phaseId: gasPhaseId, speciesIds: [family.species[1].id] }],
      [],
      [],
    );
  });

  it("requires a gas phase when the family has no gas phase", () => {
    const familyWithPhases: Family = {
      ...family,
      phases: [
        {
          id: "333-333-333-333-001",
          name: "Aqueous",
          description: null,
          speciesIds: [],
        },
        {
          id: "333-333-333-333-002",
          name: "Organic",
          description: null,
          speciesIds: [],
        },
      ],
    };
    const onUpdate = renderEditor(
      { ...makeReaction("ARRHENIUS", { A: { value: 1 } }), reactants: [] },
      vi.fn(),
      familyWithPhases,
    );

    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(
      screen.getByText("Select a gas phase for this reaction"),
    ).toBeTruthy();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("does not show the phase field when the family has one phase", () => {
    const onUpdate = renderEditor(
      makeReaction("ARRHENIUS", { A: { value: 1 } }),
      vi.fn(),
      {
        ...family,
        phases: [
          {
            id: "333-333-333-333-001",
            name: "gas",
            description: null,
            speciesIds: [],
          },
        ],
      },
    );

    expect(screen.queryByTestId("reaction-gas-phase-select")).toBeNull();
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate.mock.calls[0][0].gasPhaseId).toBe("333-333-333-333-001");
    expect(onUpdate.mock.calls[0][1]).toEqual([
      {
        phaseId: "333-333-333-333-001",
        speciesIds: family.species.map((species) => species.id),
      },
    ]);
  });

  it("creates a species for an unknown name in the equation", () => {
    const onUpdate = renderEditor(
      { ...makeReaction("ARRHENIUS", { A: { value: 1 } }), reactants: [] },
      vi.fn(),
      {
        ...family,
        phases: [
          {
            id: "333-333-333-333-001",
            name: "gas",
            description: null,
            speciesIds: family.species.map((species) => species.id),
          },
        ],
      },
    );

    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    fireEvent.change(equation, { target: { value: "OH + NO3 + M -> NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(screen.getByText(/Unknown species: NO3/)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: 'Create species "NO3"' }),
    );
    fireEvent.click(screen.getByRole("button", { name: 'Create species "M"' }));
    expect(screen.queryByTestId("unknown-species")).toBeNull();
    expect(equation.value).toBe("OH + NO3 + M -> NO2");

    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    const [saved, additions, newSpecies] = onUpdate.mock.calls[0];
    expect(newSpecies.map((s: { name: string }) => s.name)).toEqual([
      "NO3",
      "M",
    ]);
    expect(newSpecies[1].isThirdBody).toBe(true);
    expect(saved.reactants).toHaveLength(3);
    expect(additions[0].speciesIds).toEqual(
      newSpecies.map((s: { id: string }) => s.id),
    );
  });

  it("uses the suggested species for a name in another case", () => {
    const onUpdate = renderEditor({
      ...makeReaction("ARRHENIUS", { A: { value: 1 } }),
      reactants: [],
    });

    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    fireEvent.change(equation, { target: { value: "2 oh -> NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: 'Use "OH"' }));

    expect(equation.value).toBe("2 OH -> NO2");
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate.mock.calls[0][0].reactants).toEqual([
      { speciesId: family.species[0].id, coefficient: 2 },
    ]);
    expect(onUpdate.mock.calls[0][2]).toEqual([]);
  });

  it("does not keep a created species when the equation no longer uses it", () => {
    const onUpdate = renderEditor({
      ...makeReaction("ARRHENIUS", { A: { value: 1 } }),
      reactants: [],
    });

    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    fireEvent.change(equation, { target: { value: "NO3 -> NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    fireEvent.click(
      screen.getByRole("button", { name: 'Create species "NO3"' }),
    );
    fireEvent.change(equation, { target: { value: "OH -> NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });

    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate.mock.calls[0][2]).toEqual([]);
  });

  it("changes the phase without a question and keeps the species", () => {
    const gasPhaseId = "333-333-333-333-001";
    const aerosolPhaseId = "333-333-333-333-002";
    const familyWithPhases: Family = {
      ...family,
      phases: [
        {
          id: gasPhaseId,
          name: "Gas",
          description: null,
          speciesIds: family.species.map((species) => species.id),
        },
        {
          id: aerosolPhaseId,
          name: "Aerosol",
          description: null,
          speciesIds: [family.species[1].id],
        },
      ],
    };
    const onUpdate = vi.fn();
    renderEditor(
      {
        ...makeReaction("ARRHENIUS", { A: { value: 1 } }),
        gasPhaseId,
      },
      onUpdate,
      familyWithPhases,
    );

    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    const before = equation.value;
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Gas Phase" }));
    fireEvent.click(screen.getByRole("option", { name: "Aerosol" }));

    expect(screen.queryByText(/does not contain/)).toBeNull();
    expect(
      screen
        .getByTestId("reaction-gas-phase-select")
        .querySelector(".MuiSelect-select"),
    ).toHaveTextContent("Aerosol");
    expect(equation.value).toBe(before);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("adds the reactants and products to a newly selected phase on save", () => {
    const gasPhaseId = "333-333-333-333-001";
    const aerosolPhaseId = "333-333-333-333-002";
    const familyWithPhases: Family = {
      ...family,
      phases: [
        {
          id: gasPhaseId,
          name: "Gas",
          description: null,
          speciesIds: family.species.map((species) => species.id),
        },
        {
          id: aerosolPhaseId,
          name: "Aerosol",
          description: null,
          speciesIds: [],
        },
      ],
    };
    const onUpdate = vi.fn();
    renderEditor(
      {
        ...makeReaction("ARRHENIUS", { A: { value: 1 } }),
        gasPhaseId,
        products: [{ speciesId: family.species[0].id, coefficient: 1 }],
      },
      onUpdate,
      familyWithPhases,
    );

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Gas Phase" }));
    fireEvent.click(screen.getByRole("option", { name: "Aerosol" }));

    expect(onUpdate).not.toHaveBeenCalled();
    expect(
      screen
        .getByTestId("reaction-gas-phase-select")
        .querySelector(".MuiSelect-select"),
    ).toHaveTextContent("Aerosol");

    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ gasPhaseId: aerosolPhaseId }),
      [
        {
          phaseId: aerosolPhaseId,
          speciesIds: [family.species[0].id, family.species[1].id],
        },
      ],
      [],
      [],
    );
  });

  it("does not add species to a phase when reaction edits are canceled", () => {
    const gasPhaseId = "333-333-333-333-001";
    const aerosolPhaseId = "333-333-333-333-002";
    const familyWithPhases: Family = {
      ...family,
      phases: [
        {
          id: gasPhaseId,
          name: "Gas",
          description: null,
          speciesIds: family.species.map((species) => species.id),
        },
        {
          id: aerosolPhaseId,
          name: "Aerosol",
          description: null,
          speciesIds: [],
        },
      ],
    };
    const onUpdate = vi.fn();
    renderEditor(
      {
        ...makeReaction("ARRHENIUS", { A: { value: 1 } }),
        gasPhaseId,
      },
      onUpdate,
      familyWithPhases,
    );

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Gas Phase" }));
    fireEvent.click(screen.getByRole("option", { name: "Aerosol" }));
    fireEvent.click(screen.getByLabelText("Cancel Edit"));

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("edits the alkoxy and nitrate products of a branched reaction", () => {
    const onUpdate = renderEditor({
      ...makeReaction("BRANCHED_NO_RO2", {}),
      // A product without a branch is in the first branch.
      products: [{ speciesId: "111-111-111-111-001", coefficient: 1 }],
    });
    const equation = screen.getByLabelText(
      "Equation (alkoxy | nitrate)",
    ) as HTMLInputElement;
    expect(equation.value).toBe("OH + NO2 -> OH |");

    // A species can be in only one branch.
    fireEvent.change(equation, { target: { value: "OH + NO2 -> OH | OH" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(
      screen.getByText("OH can be in only one product branch"),
    ).toBeTruthy();

    fireEvent.change(equation, {
      target: { value: "OH + NO2 -> OH | 2 NO2" },
    });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));

    const saved: Reaction = onUpdate.mock.calls[0][0];
    expect(saved.products).toEqual([
      { speciesId: "111-111-111-111-001", coefficient: 1, branch: "alkoxy" },
      { speciesId: "111-111-111-111-002", coefficient: 2, branch: "nitrate" },
    ]);
  });

  it("allows coefficients for emissions and one-reactant types", () => {
    const onUpdate = renderEditor({
      ...makeReaction("EMISSION", {}),
      reactants: [],
    });
    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    // An emission has only one product, with any coefficient.
    fireEvent.change(equation, { target: { value: "-> 2 NO2 + OH" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(
      screen.getByText("This reaction type has only one product"),
    ).toBeTruthy();
    fireEvent.change(equation, { target: { value: "-> 2 NO2" } });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate.mock.calls[0][0].products).toEqual([
      { speciesId: "111-111-111-111-002", coefficient: 2 },
    ]);
    cleanup();

    const onLossUpdate = renderEditor(makeReaction("FIRST_ORDER_LOSS", {}));
    const lossEquation = screen.getByLabelText("Equation") as HTMLInputElement;
    // A first-order loss has only one reactant, with any coefficient.
    expect(lossEquation.value).toBe("OH ->");
    fireEvent.change(lossEquation, { target: { value: "OH + NO2 ->" } });
    fireEvent.keyDown(lossEquation, { key: "Enter" });
    expect(
      screen.getByText("This reaction type has only one reactant"),
    ).toBeTruthy();
    fireEvent.change(lossEquation, { target: { value: "0.5 OH ->" } });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onLossUpdate.mock.calls[0][0].reactants).toEqual([
      { speciesId: "111-111-111-111-001", coefficient: 0.5 },
    ]);
  });

  it("handles equation and gas-phase species for surface reactions", () => {
    const onSurfaceUpdate = renderEditor({
      ...makeReaction("SURFACE", { reactionProbability: 0.02 }),
      reactants: [],
      gasPhaseSpeciesId: "111-111-111-111-001" as any, // OH
      products: [
        {
          speciesId: "111-111-111-111-002" as any, // NO2
          coefficient: 2,
          branch: "gas-phase",
        },
      ],
    });
    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    expect(equation.value).toBe("OH -> 2 NO2");

    // Only one reactant is allowed
    fireEvent.change(equation, { target: { value: "OH + NO2 -> 2 NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(
      screen.getByText("This reaction type has only one reactant"),
    ).toBeTruthy();

    // Reactant coefficient must be 1
    fireEvent.change(equation, { target: { value: "2 OH -> 2 NO2" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(
      screen.getByText("The gas-phase reactant must have a coefficient of 1"),
    ).toBeTruthy();

    // Valid equation edit updates gasPhaseSpeciesId and keeps reactants empty
    fireEvent.change(equation, { target: { value: "NO2 -> OH" } });
    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    const saved = onSurfaceUpdate.mock.calls[0][0];
    expect(saved.gasPhaseSpeciesId).toBe("111-111-111-111-002");
    expect(saved.reactants).toEqual([]);
    expect(saved.products).toEqual([
      {
        speciesId: "111-111-111-111-001",
        coefficient: 1,
        branch: "gas-phase",
      },
    ]);
  });

  it("adds a gas-phase species from outside the phase to the phase on save", () => {
    const gasPhaseId = "333-333-333-333-001";
    const familyWithPhases: Family = {
      ...family,
      phases: [
        {
          id: gasPhaseId as any,
          name: "Gas Phase",
          description: null,
          speciesIds: ["111-111-111-111-001" as any], // Only OH
        },
      ],
    };

    const onUpdate = renderEditor(
      {
        ...makeReaction("SURFACE", { reactionProbability: 0.02 }),
        gasPhaseId: gasPhaseId as any,
        gasPhaseSpeciesId: "111-111-111-111-001" as any, // OH
        reactants: [],
        products: [
          {
            speciesId: "111-111-111-111-001" as any,
            coefficient: 1,
            branch: "gas-phase",
          },
        ],
      },
      vi.fn(),
      familyWithPhases,
    );

    const equation = screen.getByLabelText("Equation") as HTMLInputElement;
    expect(equation.value).toBe("OH -> OH");

    // NO2 is in the family but not in the phase. The save adds it to the phase.
    fireEvent.change(equation, { target: { value: "NO2 -> OH" } });
    fireEvent.keyDown(equation, { key: "Enter" });
    expect(screen.queryByText(/not in the selected gas phase/)).toBeNull();

    fireEvent.click(screen.getByTestId("save-reaction-changes"));
    expect(onUpdate.mock.calls[0][0].gasPhaseSpeciesId).toBe(
      "111-111-111-111-002",
    );
    expect(onUpdate.mock.calls[0][1]).toEqual([
      { phaseId: gasPhaseId, speciesIds: ["111-111-111-111-002"] },
    ]);
  });

  describe("mechanisms tab", () => {
    const withMechanisms: Family = {
      ...family,
      mechanisms: [
        {
          id: "444-444-444-444-001",
          familyId: family.id,
          name: "Has it",
          description: null,
          speciesIds: [],
          reactionIds: ["222-222-222-222-222"],
          phaseIds: [],
        },
        {
          id: "444-444-444-444-002",
          familyId: family.id,
          name: "Other",
          description: null,
          speciesIds: [],
          reactionIds: [],
          phaseIds: [],
        },
      ],
    };

    it("changes the mechanisms of the reaction on save", () => {
      const onUpdate = renderEditor(
        makeReaction("ARRHENIUS", { A: { value: 1 } }),
        vi.fn(),
        withMechanisms,
      );
      const tab = screen.getByTestId("reaction-mechanisms-tab");
      expect(tab).toHaveTextContent("Mechanisms (1)");
      fireEvent.click(tab);

      const hasIt = screen.getByRole("checkbox", { name: "In Has it" });
      const other = screen.getByRole("checkbox", { name: "In Other" });
      expect(hasIt).toBeChecked();
      expect(other).not.toBeChecked();
      fireEvent.click(hasIt);
      fireEvent.click(other);

      fireEvent.click(screen.getByTestId("save-reaction-changes"));
      expect(onUpdate.mock.calls[0][3]).toEqual(["444-444-444-444-002"]);
    });

    it("keeps the typed details when the user changes the tab", () => {
      const onUpdate = renderEditor(
        makeReaction("ARRHENIUS", { A: { value: 1 } }),
        vi.fn(),
        withMechanisms,
      );
      fireEvent.change(screen.getByLabelText("Name"), {
        target: { value: "Renamed" },
      });
      fireEvent.click(screen.getByTestId("reaction-mechanisms-tab"));
      fireEvent.click(screen.getByRole("tab", { name: "Details" }));
      expect(screen.getByLabelText("Name")).toHaveValue("Renamed");

      fireEvent.click(screen.getByTestId("save-reaction-changes"));
      expect(onUpdate.mock.calls[0][0].name).toBe("Renamed");
      expect(onUpdate.mock.calls[0][3]).toEqual(["444-444-444-444-001"]);
    });
  });
});
