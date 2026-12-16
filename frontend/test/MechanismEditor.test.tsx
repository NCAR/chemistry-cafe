import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  MechanismEditor,
  MechanismEditorProps,
} from "../src/components/MechanismEditor";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";
import { reactionToString } from "../src/helpers/stringify";
import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  Species,
} from "../src/types/chemistryModels";

type Id = `${string}-${string}-${string}-${string}-${string}`;

const FAMILY_ID: Id = "111-111-111-111-111";
const OH_ID: Id = "111-111-111-111-001";
const NO2_ID: Id = "111-111-111-111-002";
const HNO3_ID: Id = "111-111-111-111-003";
const O3_ID: Id = "111-111-111-111-004";
const UNKNOWN_ID: Id = "111-111-111-111-999";
const TROE_ID: Id = "222-222-222-222-001";
const ARRHENIUS_ID: Id = "222-222-222-222-002";
const THIRD_ID: Id = "222-222-222-222-003";
const GAS_ID: Id = "333-333-333-333-001";
const AEROSOL_ID: Id = "333-333-333-333-002";

const makeSpecies = (id: Id, name: string): Species => ({
  id,
  name,
  description: null,
});

const makeReaction = (
  id: Id,
  name: string,
  type: Reaction["type"],
  reactants: Array<Id>,
  attributes: Reaction["attributes"],
): Reaction => ({
  id,
  name,
  description: null,
  type,
  reactants: reactants.map((speciesId) => ({ speciesId, coefficient: 1 })),
  products: [],
  attributes,
});

const makePhase = (id: Id, name: string, speciesIds: Array<Id>): Phase => ({
  id,
  name,
  description: null,
  speciesIds,
  diffusionCoefficients: {},
});

// The mechanism has two of the four species, two of the three reactions, and
// one of the two phases. The two reactions have different types, so the table
// of reactions shows their names.
const mechanism: Mechanism = {
  id: "444-444-444-444-001",
  familyId: FAMILY_ID,
  name: "Test Mechanism",
  description: "A test mechanism",
  speciesIds: [OH_ID, NO2_ID],
  reactionIds: [TROE_ID, ARRHENIUS_ID],
  phaseIds: [GAS_ID],
};

const thirdReaction = makeReaction(
  THIRD_ID,
  "Third reaction",
  "ARRHENIUS",
  [HNO3_ID],
  { A: { value: 1 } },
);

const family: Family = {
  id: FAMILY_ID,
  name: "Test Family",
  isPublic: false,
  description: "",
  owner: null,
  mechanisms: [mechanism],
  species: [
    makeSpecies(OH_ID, "OH"),
    makeSpecies(NO2_ID, "NO2"),
    makeSpecies(HNO3_ID, "HNO3"),
    makeSpecies(O3_ID, "O3"),
  ],
  reactions: [
    makeReaction(TROE_ID, "Troe reaction", "TROE", [OH_ID, NO2_ID], {
      k0A: { value: 1 },
      kinfA: { value: 1 },
    }),
    makeReaction(
      ARRHENIUS_ID,
      "Arrhenius reaction",
      "ARRHENIUS",
      [OH_ID, NO2_ID],
      { A: { value: 1 } },
    ),
    thirdReaction,
  ],
  phases: [
    makePhase(GAS_ID, "Gas", [OH_ID, NO2_ID]),
    makePhase(AEROSOL_ID, "Aerosol", [HNO3_ID]),
  ],
};

const editor = (props: MechanismEditorProps) => (
  <CustomThemeProvider>
    <MechanismEditor {...props} />
  </CustomThemeProvider>
);

function renderEditor(
  shownMechanism: Mechanism = mechanism,
  shownFamily: Family = family,
  readOnly = false,
) {
  const updateMechanism = vi.fn();
  const navigateBack = vi.fn();
  const props: MechanismEditorProps = {
    family: shownFamily,
    mechanism: shownMechanism,
    updateMechanism,
    navigateBack,
    readOnly,
  };
  const view = render(editor(props));
  return {
    updateMechanism,
    navigateBack,
    // The parent of the editor gives a new mechanism after a save.
    rerender: (next: Mechanism) =>
      view.rerender(editor({ ...props, mechanism: next })),
  };
}

const openTab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));

// The Apply Changes button has the same aria-label as the Back button, so
// the tests find it by its text.
const applyButton = () => screen.getByText("Apply Changes").closest("button")!;

// The row of the grid that shows the text.
const findRow = async (text: string) =>
  (await screen.findByText(text)).closest('[role="row"]') as HTMLElement;

// The modal that is open: a dialog, or a popover that asks to confirm.
const openModal = () => document.querySelector<HTMLElement>(".MuiModal-root");

// Selects the row with the text and clicks the remove button of the tab. The
// rows go at once, with no confirm modal.
const removeRow = async (text: string, deleteTestId: string) => {
  // The button is disabled until a row is selected.
  expect(await screen.findByTestId(deleteTestId)).toBeDisabled();
  fireEvent.click(within(await findRow(text)).getByRole("checkbox"));
  fireEvent.click(await screen.findByTestId(deleteTestId));
  expect(openModal()).toBeNull();
};

// Opens the add dialog of a tab. Each item of the dialog has a check box. The
// add button has an aria-label of its own, so the test finds it by its text.
const openAddDialog = (buttonText: string, dialogName: string) => {
  fireEvent.click(screen.getByText(buttonText).closest("button")!);
  return screen.getByRole("dialog", { name: dialogName });
};

// The texts of the items in the dialog.
const itemLabels = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole("checkbox")
    .map((box) => box.closest("label")!.textContent);

const addButtonOf = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", {
    name: /^Add Selected/,
  }) as HTMLButtonElement;

describe("MechanismEditor info tab", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the tabs and starts on the info of the mechanism", () => {
    renderEditor();

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Info",
      "Reactions",
      "Species",
      "Phases",
    ]);
    expect(
      screen.getByRole("heading", { name: "Test Mechanism Info" }),
    ).toBeTruthy();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
      "Test Mechanism",
    );
    expect(
      (screen.getByLabelText("Description") as HTMLTextAreaElement).value,
    ).toBe("A test mechanism");
  });

  it("shows a placeholder in the headings for a mechanism without a name", () => {
    renderEditor({ ...mechanism, name: "" });

    expect(
      screen.getByRole("heading", { name: "<No Name> Info" }),
    ).toBeTruthy();
  });

  it("goes back to the list", () => {
    const { navigateBack } = renderEditor();

    fireEvent.click(screen.getByText("Back"));

    expect(navigateBack).toHaveBeenCalledTimes(1);
  });

  it("saves the edited name and description only after Apply Changes", () => {
    const { updateMechanism } = renderEditor();
    expect(applyButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Renamed" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "New description" },
    });
    expect(applyButton().disabled).toBe(false);
    expect(updateMechanism).not.toHaveBeenCalled();

    fireEvent.click(applyButton());

    expect(updateMechanism).toHaveBeenCalledTimes(1);
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      name: "Renamed",
      description: "New description",
    });
  });

  it("opens the other properties to edit them", () => {
    renderEditor({ ...mechanism, otherProperties: { scale: 2 } });

    fireEvent.click(screen.getByLabelText("Edit mechanism other properties"));

    expect(screen.getByText("Save Changes")).toBeTruthy();
  });

  it("opens the other properties only to view them when read-only", () => {
    renderEditor({ ...mechanism, otherProperties: { scale: 2 } }, family, true);

    expect(
      screen.queryByLabelText("Edit mechanism other properties"),
    ).toBeNull();
    fireEvent.click(screen.getByLabelText("View mechanism other properties"));

    expect(screen.queryByText("Save Changes")).toBeNull();
    expect(screen.queryByText("Import JSON")).toBeNull();
    expect(screen.getByText("Close")).toBeTruthy();
  });

  it("disables Apply Changes again when the saved mechanism comes back", () => {
    const { updateMechanism, rerender } = renderEditor();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Renamed" },
    });
    fireEvent.click(applyButton());
    expect(applyButton().disabled).toBe(false);

    rerender(updateMechanism.mock.calls[0][0] as Mechanism);

    expect(applyButton().disabled).toBe(true);
    expect(screen.getByRole("heading", { name: "Renamed Info" })).toBeTruthy();
  });

  it("displays the verified chip with date after the title when verified", () => {
    const verifiedMech: Mechanism = {
      ...mechanism,
      verified: true,
      verifiedDate: "2026-11-08T12:00:00Z",
    };
    renderEditor(verifiedMech);

    const heading = screen.getByRole("heading", {
      name: "Test Mechanism Info",
    });
    expect(heading).toBeTruthy();

    const chip = screen.getByTestId("mechanism-verified-chip");
    expect(chip).toBeInTheDocument();
    expect(chip).toHaveTextContent(/Verified Nov 8, 2026/i);
  });

  it("does not show the verified chip when mechanism is unverified", () => {
    renderEditor({ ...mechanism, verified: false });

    expect(
      screen.queryByTestId("mechanism-verified-chip"),
    ).not.toBeInTheDocument();
  });
});

describe("MechanismEditor compare button", () => {
  afterEach(() => {
    cleanup();
  });

  it("opens the compare page with this mechanism as A", () => {
    const original = window.location;
    const assign = vi.fn();
    window.location = { ...original, assign } as any;
    try {
      renderEditor();
      fireEvent.click(screen.getByTestId("compare-mechanism-button"));
      const url = new URL(assign.mock.calls[0][0], "http://x");
      expect(url.pathname).toBe("/compare");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        family: FAMILY_ID,
        a: mechanism.id,
      });
    } finally {
      window.location = original as any;
    }
  });
});

describe("MechanismEditor species tab", () => {
  afterEach(() => {
    cleanup();
  });

  it("removes a species from the mechanism", async () => {
    const { updateMechanism } = renderEditor();
    openTab("Species");

    await removeRow("OH", "remove-species-button");

    await waitFor(() => expect(screen.queryByText("OH")).toBeNull());
    expect(screen.getByText("NO2")).toBeTruthy();
    fireEvent.click(applyButton());
    // The reactions that use OH go with it. Both reactions use OH. The phase
    // stays, although it has OH.
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      speciesIds: [NO2_ID],
      reactionIds: [],
    });
  });

  it("adds species of the family that the mechanism does not have", async () => {
    const { updateMechanism } = renderEditor();
    openTab("Species");

    const dialog = openAddDialog("Add Species", "Add Species");
    // The dialog leaves out the species of the mechanism.
    expect(itemLabels(dialog)).toEqual(["HNO3", "O3"]);
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "O3" }));
    fireEvent.click(addButtonOf(dialog));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByText("O3")).toBeTruthy();
    fireEvent.click(applyButton());
    // The new species are first.
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      speciesIds: [O3_ID, OH_ID, NO2_ID],
    });
  });
});

describe("MechanismEditor reactions tab", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the reactions of the mechanism", async () => {
    renderEditor();
    openTab("Reactions");

    expect(
      screen.getByRole("heading", { name: "Test Mechanism Reactions" }),
    ).toBeTruthy();
    expect(await screen.findByText("Troe reaction")).toBeTruthy();
    expect(screen.getByText("Arrhenius reaction")).toBeTruthy();
    expect(screen.queryByText("Third reaction")).toBeNull();
  });

  it("keeps matches when the search column becomes hidden", async () => {
    const searchFamily: Family = {
      ...family,
      reactions: family.reactions.map((reaction) => ({
        ...reaction,
        name: reaction.id === ARRHENIUS_ID ? "reaction-0" : "other",
      })),
    };
    renderEditor(mechanism, searchFamily);
    openTab("Reactions");

    fireEvent.change(screen.getByPlaceholderText("Search reactions"), {
      target: { value: "reaction-0" },
    });

    expect(await screen.findByText("Showing 1 of 2")).toBeTruthy();
    expect(
      await screen.findByRole("columnheader", { name: /^A/ }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(
        within(screen.getByRole("grid")).queryByRole("columnheader", {
          name: "Name",
        }),
      ).toBeNull();
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByText("Showing 1 of 2")).toBeTruthy();
  });

  it("removes a reaction from the mechanism", async () => {
    const { updateMechanism } = renderEditor();
    openTab("Reactions");

    await removeRow("Troe reaction", "remove-reactions-button");

    await waitFor(() => expect(screen.queryByText("Troe reaction")).toBeNull());
    // One header row and the Arrhenius reaction.
    expect(within(screen.getByRole("grid")).getAllByRole("row")).toHaveLength(
      2,
    );
    fireEvent.click(applyButton());
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      reactionIds: [ARRHENIUS_ID],
    });
  });

  it("adds reactions of the family that the mechanism does not have", async () => {
    const { updateMechanism } = renderEditor();
    openTab("Reactions");

    const dialog = openAddDialog("Add Reaction", "Add Reactions");
    // The dialog leaves out the reactions of the mechanism.
    expect(itemLabels(dialog)).toEqual([
      reactionToString(thirdReaction, family.species),
    ]);
    fireEvent.click(within(dialog).getAllByRole("checkbox")[0]);
    fireEvent.click(addButtonOf(dialog));

    expect(await screen.findByText("Third reaction")).toBeTruthy();
    fireEvent.click(applyButton());
    // The new reactions are first. The reaction brings its species.
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      reactionIds: [THIRD_ID, TROE_ID, ARRHENIUS_ID],
      speciesIds: [OH_ID, NO2_ID, HNO3_ID],
    });
  });

  it("adds the phase of a new reaction", async () => {
    const withPhase: Family = {
      ...family,
      reactions: family.reactions.map((r) =>
        r.id === THIRD_ID ? { ...r, gasPhaseId: AEROSOL_ID } : r,
      ),
    };
    const { updateMechanism } = renderEditor(mechanism, withPhase);
    openTab("Reactions");

    const dialog = openAddDialog("Add Reaction", "Add Reactions");
    fireEvent.click(within(dialog).getAllByRole("checkbox")[0]);
    fireEvent.click(addButtonOf(dialog));
    fireEvent.click(applyButton());

    expect(updateMechanism.mock.calls[0][0].phaseIds).toEqual([
      GAS_ID,
      AEROSOL_ID,
    ]);
  });

  it("removes the species that no other reaction uses, with no question", async () => {
    const mechanismWithThird: Mechanism = {
      ...mechanism,
      speciesIds: [OH_ID, NO2_ID, HNO3_ID, O3_ID],
      reactionIds: [TROE_ID, ARRHENIUS_ID, THIRD_ID],
    };
    const { updateMechanism } = renderEditor(mechanismWithThird);
    openTab("Reactions");

    await removeRow("Third reaction", "remove-reactions-button");
    fireEvent.click(applyButton());

    // O3 is an extra species that no reaction uses, so it stays.
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanismWithThird,
      reactionIds: [TROE_ID, ARRHENIUS_ID],
      speciesIds: [OH_ID, NO2_ID, O3_ID],
    });
  });
});

describe("MechanismEditor with one phase", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the Phases tab", () => {
    renderEditor(mechanism, { ...family, phases: [family.phases[0]] });
    expect(screen.getByRole("tab", { name: /Phases/ })).toBeTruthy();
  });
});

describe("MechanismEditor phases tab", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the phases of the mechanism with the names of their species", async () => {
    renderEditor();
    openTab("Phases");

    expect(
      screen.getByRole("heading", { name: "Test Mechanism Phases" }),
    ).toBeTruthy();
    expect(await screen.findByText("Gas")).toBeTruthy();
    expect(screen.getByText("OH, NO2")).toBeTruthy();
    expect(screen.queryByText("Aerosol")).toBeNull();
  });

  it("removes a phase from the mechanism", async () => {
    const { updateMechanism } = renderEditor();
    openTab("Phases");

    await removeRow("Gas", "remove-phases-button");

    await waitFor(() => expect(screen.queryByText("Gas")).toBeNull());
    fireEvent.click(applyButton());
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      phaseIds: [],
    });
  });

  it("adds phases of the family that the mechanism does not have", async () => {
    const { updateMechanism } = renderEditor();
    openTab("Phases");

    const dialog = openAddDialog("Add Phase", "Add Phases");
    // The dialog leaves out the phases of the mechanism.
    expect(itemLabels(dialog)).toEqual(["Aerosol"]);
    fireEvent.click(within(dialog).getAllByRole("checkbox")[0]);
    fireEvent.click(addButtonOf(dialog));

    // The species of the new phase show in the table.
    expect(await screen.findByText("HNO3")).toBeTruthy();
    fireEvent.click(applyButton());
    // The new phases are first.
    expect(updateMechanism).toHaveBeenCalledWith({
      ...mechanism,
      phaseIds: [AEROSOL_ID, GAS_ID],
    });
  });
});

describe("MechanismEditor tables", () => {
  afterEach(() => {
    cleanup();
  });

  it("keeps the cells read-only", async () => {
    renderEditor();

    // The family editor edits these cells with a double-click.
    const cases: Array<[string, string]> = [
      ["Species", "OH"],
      ["Reactions", "Troe reaction"],
      ["Phases", "Gas"],
    ];
    for (const [tab, text] of cases) {
      openTab(tab);
      const cell = (await screen.findByText(text)).closest(
        '[role="gridcell"]',
      ) as HTMLElement;

      fireEvent.doubleClick(cell);

      expect(within(cell).queryByRole("textbox")).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// Edge cases that repeat on the three tabs
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

type TabCase = {
  tab: "Species" | "Reactions" | "Phases";
  /** The property of the mechanism with the IDs of the tab. */
  key: "speciesIds" | "reactionIds" | "phaseIds";
  addButton: string;
  /** The name of the add dialog, and the noun in its search field. */
  dialogName: string;
  noun: string;
  /** The test ID of the button that deletes the selected rows. */
  deleteTestId: string;
  /** What the dialog shows when it has no items, and when none matches. */
  noItemsText: string;
  noMatchText: string;
  /** The IDs of all items of the family, in the order of the dialog. */
  allIds: Array<Id>;
  /** The first two items of the mechanism, with their texts in the table. */
  first: { id: Id; text: string };
  second: { id: Id; text: string };
  /** A search that finds one item when the mechanism has none. */
  searchText: string;
  matchedId: Id;
  /** After the removal of the first item: the IDs that stay... */
  afterRemove: Array<Id>;
  /** ...the number of items that the dialog then shows... */
  listedAfterRemove: number;
  /** ...and the item of the dialog that the test chooses. */
  pickIndex: number;
  picked: Id;
  /** The other properties of the mechanism that the removal changes. */
  alsoRemoved: Partial<Mechanism>;
};

// The dialogs list the species by name, the reactions by equation, and the
// phases by name, in alphabetical order. Numbers in the text sort by value.
const byText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

// The IDs of the given reactions of the family, in the order of the dialog.
const reactionIdsByEquation = (ids: Array<Id>) =>
  family.reactions
    .filter((reaction) => ids.includes(reaction.id))
    .sort((a, b) =>
      byText(
        reactionToString(a, family.species),
        reactionToString(b, family.species),
      ),
    )
    .map((reaction) => reaction.id);

const tabCases: Array<TabCase> = [
  {
    tab: "Species",
    key: "speciesIds",
    addButton: "Add Species",
    dialogName: "Add Species",
    noun: "Species",
    deleteTestId: "remove-species-button",
    noItemsText: "No species available.",
    noMatchText: "No matching species.",
    // The species are in alphabetical order.
    allIds: [HNO3_ID, NO2_ID, O3_ID, OH_ID],
    first: { id: OH_ID, text: "OH" },
    second: { id: NO2_ID, text: "NO2" },
    searchText: "hn",
    matchedId: HNO3_ID,
    afterRemove: [NO2_ID],
    listedAfterRemove: 3,
    pickIndex: 0,
    picked: HNO3_ID,
    // Removing OH also removes the reactions that use it. The phase stays.
    alsoRemoved: { reactionIds: [], phaseIds: [GAS_ID] },
  },
  {
    tab: "Reactions",
    key: "reactionIds",
    addButton: "Add Reaction",
    dialogName: "Add Reactions",
    noun: "Reactions",
    deleteTestId: "remove-reactions-button",
    noItemsText: "No reactions available.",
    noMatchText: "No matching reactions.",
    // The reactions are in the alphabetical order of their equations.
    allIds: reactionIdsByEquation([TROE_ID, ARRHENIUS_ID, THIRD_ID]),
    first: { id: TROE_ID, text: "Troe reaction" },
    second: { id: ARRHENIUS_ID, text: "Arrhenius reaction" },
    // Only the third reaction has HNO3 in its equation.
    searchText: "HNO3",
    matchedId: THIRD_ID,
    afterRemove: [ARRHENIUS_ID],
    listedAfterRemove: 2,
    // After the removal of the Troe reaction, the dialog lists the Troe
    // reaction and the third reaction.
    pickIndex: reactionIdsByEquation([TROE_ID, THIRD_ID]).indexOf(THIRD_ID),
    picked: THIRD_ID,
    alsoRemoved: {},
  },
  {
    tab: "Phases",
    key: "phaseIds",
    addButton: "Add Phase",
    dialogName: "Add Phases",
    noun: "Phases",
    deleteTestId: "remove-phases-button",
    noItemsText: "No phases available.",
    noMatchText: "No matching phases.",
    // The phases are in the alphabetical order of their names.
    allIds: [AEROSOL_ID, GAS_ID],
    first: { id: GAS_ID, text: "Gas" },
    second: { id: AEROSOL_ID, text: "Aerosol" },
    searchText: "aero",
    matchedId: AEROSOL_ID,
    afterRemove: [],
    listedAfterRemove: 2,
    pickIndex: 0,
    picked: AEROSOL_ID,
    alsoRemoved: {},
  },
];

describe.each(tabCases)("MechanismEditor $tab tab edge cases", (c) => {
  afterEach(() => {
    cleanup();
  });

  const withIds = (ids: Array<Id>) =>
    ({ ...mechanism, [c.key]: ids }) as Mechanism;
  const openDialog = () => openAddDialog(c.addButton, c.dialogName);
  const gridRows = () => within(screen.getByRole("grid")).getAllByRole("row");

  it("shows each item once and no unknown items", async () => {
    renderEditor(withIds([c.first.id, c.first.id, UNKNOWN_ID, c.second.id]));
    openTab(c.tab);

    expect(
      screen.getByRole("heading", { name: `Test Mechanism ${c.tab}` }),
    ).toBeTruthy();
    // A second row for the repeated ID would make this query find two.
    await screen.findByText(c.first.text);
    expect(screen.getByText(c.second.text)).toBeTruthy();
    // One header row and the two items.
    expect(gridRows()).toHaveLength(3);
  });

  it("shows an empty table and offers every item when the mechanism has none", async () => {
    const { updateMechanism } = renderEditor(withIds([]));
    openTab(c.tab);

    // Only the header row.
    await waitFor(() => expect(gridRows()).toHaveLength(1));
    expect(applyButton().disabled).toBe(true);

    const dialog = openDialog();
    expect(itemLabels(dialog)).toHaveLength(c.allIds.length);
    fireEvent.click(within(dialog).getAllByRole("checkbox")[0]);
    fireEvent.click(addButtonOf(dialog));
    fireEvent.click(applyButton());

    expect(updateMechanism).toHaveBeenCalledWith(
      expect.objectContaining({ [c.key]: [c.allIds[0]] }),
    );
  });

  it("tells that no item is left when the mechanism has all of them", () => {
    renderEditor(withIds(c.allIds));
    openTab(c.tab);

    const dialog = openDialog();

    expect(within(dialog).getByText(c.noItemsText)).toBeTruthy();
    expect(within(dialog).queryAllByRole("checkbox")).toHaveLength(0);
    expect(
      (
        within(dialog).getByRole("button", {
          name: "Select All",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(addButtonOf(dialog).disabled).toBe(true);
  });

  it("adds nothing when the dialog is cancelled, and starts empty when it opens again", async () => {
    renderEditor();
    openTab(c.tab);
    await screen.findByText(c.first.text);

    const dialog = openDialog();
    fireEvent.click(within(dialog).getAllByRole("checkbox")[0]);
    expect(addButtonOf(dialog).textContent).toBe("Add Selected (1)");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(applyButton().disabled).toBe(true);
    expect(gridRows()).toHaveLength(mechanism[c.key].length + 1);

    const again = openDialog();
    expect(
      within(again)
        .getAllByRole("checkbox")
        .every((box) => !(box as HTMLInputElement).checked),
    ).toBe(true);
    expect(addButtonOf(again).textContent).toBe("Add Selected (0)");
  });

  it("adds all items at once with Select All", () => {
    const { updateMechanism } = renderEditor(withIds([]));
    openTab(c.tab);

    const dialog = openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Select All" }));
    expect(addButtonOf(dialog).textContent).toBe(
      `Add Selected (${c.allIds.length})`,
    );
    fireEvent.click(addButtonOf(dialog));
    fireEvent.click(applyButton());

    // The items are in the order of the dialog.
    expect(updateMechanism).toHaveBeenCalledWith(
      expect.objectContaining({ [c.key]: c.allIds }),
    );
  });

  it("chooses only the items that the search leaves", () => {
    const { updateMechanism } = renderEditor(withIds([]));
    openTab(c.tab);

    const dialog = openDialog();
    const search = within(dialog).getByLabelText(`Search ${c.noun}...`);
    fireEvent.change(search, { target: { value: c.searchText } });
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Select All" }));
    fireEvent.change(search, { target: { value: "" } });

    // The other items are still there, and not chosen.
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(
      c.allIds.length,
    );
    expect(addButtonOf(dialog).textContent).toBe("Add Selected (1)");
    fireEvent.click(addButtonOf(dialog));
    fireEvent.click(applyButton());

    expect(updateMechanism).toHaveBeenCalledWith(
      expect.objectContaining({ [c.key]: [c.matchedId] }),
    );
  });

  it("tells when no item matches the search", () => {
    renderEditor();
    openTab(c.tab);

    const dialog = openDialog();
    fireEvent.change(within(dialog).getByLabelText(`Search ${c.noun}...`), {
      target: { value: "zzz" },
    });

    expect(within(dialog).getByText(c.noMatchText)).toBeTruthy();
    expect(within(dialog).queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("keeps a removal and an addition together in one save", async () => {
    const { updateMechanism } = renderEditor();
    openTab(c.tab);

    await removeRow(c.first.text, c.deleteTestId);
    const dialog = openDialog();
    // The removed item is in the dialog again.
    expect(itemLabels(dialog)).toHaveLength(c.listedAfterRemove);
    fireEvent.click(within(dialog).getAllByRole("checkbox")[c.pickIndex]);
    fireEvent.click(addButtonOf(dialog));
    fireEvent.click(applyButton());

    expect(updateMechanism).toHaveBeenCalledTimes(1);
    // A reaction also changes the species, so only the IDs of the tab and
    // the items that the removal also removes are compared.
    expect(updateMechanism).toHaveBeenCalledWith(
      expect.objectContaining({
        [c.key]: [c.picked, ...c.afterRemove],
        ...c.alsoRemoved,
      }),
    );
  });
});

// A table shows 20 rows for each page. The names sort in the order of the
// IDs, and the reactions alternate between two types so that their names show.
const manyIds: Array<Id> = Array.from(
  { length: 25 },
  (_, index) => `555-555-555-555-${pad(index + 1)}` as Id,
);

const longCases: Array<{
  tab: TabCase["tab"];
  prefix: string;
  build: () => { family: Family; mechanism: Mechanism };
}> = [
  {
    tab: "Species",
    prefix: "S",
    build: () => ({
      family: {
        ...family,
        species: manyIds.map((id, index) =>
          makeSpecies(id, `S${pad(index + 1)}`),
        ),
      },
      mechanism: { ...mechanism, speciesIds: manyIds },
    }),
  },
  {
    tab: "Reactions",
    prefix: "R",
    build: () => ({
      family: {
        ...family,
        reactions: manyIds.map((id, index) =>
          makeReaction(
            id,
            `R${pad(index + 1)}`,
            index % 2 === 0 ? "ARRHENIUS" : "TROE",
            [OH_ID],
            {},
          ),
        ),
      },
      mechanism: { ...mechanism, reactionIds: manyIds },
    }),
  },
  {
    tab: "Phases",
    prefix: "P",
    build: () => ({
      family: {
        ...family,
        phases: manyIds.map((id, index) =>
          makePhase(id, `P${pad(index + 1)}`, []),
        ),
      },
      mechanism: { ...mechanism, phaseIds: manyIds },
    }),
  },
];

describe.each(longCases)(
  "MechanismEditor $tab tab with a long list",
  ({ tab, prefix, build }) => {
    afterEach(() => {
      cleanup();
    });

    it("shows the rows page by page", async () => {
      const long = build();
      renderEditor(long.mechanism, long.family);
      openTab(tab);
      const rows = () => within(screen.getByRole("grid")).getAllByRole("row");

      // One header row and the 20 rows of the first page.
      await screen.findByText(`${prefix}01`);
      expect(screen.getByText(`${prefix}20`)).toBeTruthy();
      expect(screen.queryByText(`${prefix}21`)).toBeNull();
      expect(rows()).toHaveLength(21);

      fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));

      // One header row and the last 5 rows.
      expect(await screen.findByText(`${prefix}21`)).toBeTruthy();
      expect(screen.getByText(`${prefix}25`)).toBeTruthy();
      expect(screen.queryByText(`${prefix}01`)).toBeNull();
      expect(rows()).toHaveLength(6);
    });
  },
);

describe("MechanismEditor reactions tab with one type", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the parameters of a single type, and a summary when the types differ", async () => {
    renderEditor({ ...mechanism, reactionIds: [TROE_ID] });
    openTab("Reactions");

    // One type: its parameters have their own columns, and the name hides.
    expect(
      await screen.findByRole("columnheader", { name: /^k0 A/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: /^Name/ })).toBeNull();
    expect(
      screen.queryByRole("columnheader", { name: /^Parameters/ }),
    ).toBeNull();

    // A reaction of another type brings the summary and the name back.
    const dialog = openAddDialog("Add Reaction", "Add Reactions");
    fireEvent.click(within(dialog).getAllByRole("checkbox")[0]);
    fireEvent.click(addButtonOf(dialog));

    expect(
      await screen.findByRole("columnheader", { name: /^Parameters/ }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("columnheader", { name: /^Name/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: /^k0 A/ })).toBeNull();
  });
});

describe("MechanismEditor info tab with empty values", () => {
  afterEach(() => {
    cleanup();
  });

  it.each([
    ["Name", "name"],
    ["Description", "description"],
  ])("saves an empty %s", (label, key) => {
    const { updateMechanism } = renderEditor();

    fireEvent.change(screen.getByLabelText(label), { target: { value: "" } });
    expect(applyButton().disabled).toBe(false);
    fireEvent.click(applyButton());

    expect(updateMechanism).toHaveBeenCalledWith({ ...mechanism, [key]: "" });
  });

  it("shows the placeholder in the heading after an empty name is saved", () => {
    const { updateMechanism, rerender } = renderEditor();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "" } });
    fireEvent.click(applyButton());

    rerender(updateMechanism.mock.calls[0][0] as Mechanism);

    expect(
      screen.getByRole("heading", { name: "<No Name> Info" }),
    ).toBeTruthy();
  });
});

describe("MechanismEditor add dialogs", () => {
  afterEach(() => {
    cleanup();
  });

  it("finds a reaction by its name as well as by its equation", () => {
    renderEditor({ ...mechanism, reactionIds: [] });
    openTab("Reactions");

    const dialog = openAddDialog("Add Reaction", "Add Reactions");
    fireEvent.change(within(dialog).getByLabelText("Search Reactions..."), {
      target: { value: "third reaction" },
    });

    expect(itemLabels(dialog)).toEqual([
      reactionToString(thirdReaction, family.species),
    ]);
  });

  it("keeps the choices when the editor renders again while the dialog is open", () => {
    const { rerender } = renderEditor();
    openTab("Species");
    const dialog = openAddDialog("Add Species", "Add Species");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "O3" }));

    // The editor makes a new list of choices on each render.
    rerender(mechanism);

    const again = screen.getByRole("dialog", { name: "Add Species" });
    expect(
      (within(again).getByRole("checkbox", { name: "O3" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(addButtonOf(again).textContent).toBe("Add Selected (1)");
  });
});

describe("MechanismEditor add dialogs sort their items", () => {
  afterEach(() => {
    cleanup();
  });

  it("lists species alphabetically", () => {
    renderEditor({ ...mechanism, speciesIds: [] });
    openTab("Species");

    const dialog = openAddDialog("Add Species", "Add Species");

    expect(itemLabels(dialog)).toEqual(["HNO3", "NO2", "O3", "OH"]);
  });

  it("lists reactions alphabetically by equation, not in the order of the family", () => {
    renderEditor({ ...mechanism, reactionIds: [] });
    openTab("Reactions");

    const dialog = openAddDialog("Add Reaction", "Add Reactions");

    const inFamilyOrder = family.reactions.map((reaction) =>
      reactionToString(reaction, family.species),
    );
    const labels = itemLabels(dialog);
    expect(labels).not.toEqual(inFamilyOrder);
    expect(labels).toEqual([...inFamilyOrder].sort(byText));
  });

  it("lists phases alphabetically by name, not in the order of the family", () => {
    renderEditor({ ...mechanism, phaseIds: [] });
    openTab("Phases");

    const dialog = openAddDialog("Add Phase", "Add Phases");

    // The family has the Gas phase first and the Aerosol phase second.
    expect(itemLabels(dialog)).toEqual(["Aerosol", "Gas"]);
  });
});
