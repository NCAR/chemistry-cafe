import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { UUID } from "crypto";
import { Family } from "../src/types/chemistryModels";
import {
  addSpeciesToGroup,
  deleteReactionGroups,
  deleteSpeciesGroups,
  isGroupNameTaken,
  removeSpeciesFromAllGroups,
  removeSpeciesFromGroup,
  setGroupsOfSpecies,
  setReactionGroup,
  sortGroups,
} from "../src/helpers/groups";
import { cloneFamily } from "../src/helpers/localFamilies";
import {
  apiToFrontendFamily,
  frontendToAPIFamily,
} from "../src/helpers/backendInteractions";
import {
  computePropertyDiffs,
  computeStructuralChanges,
  createEntityNameResolver,
  formatTargetType,
  groupChangeEntries,
} from "../src/helpers/historyFormatting";
import { GroupsView } from "../src/components/familyEditor/GroupsView";
import { SpeciesView } from "../src/components/familyEditor/SpeciesView";
import { ReactionsView } from "../src/components/familyEditor/ReactionsView";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";

const NO = "111-111-111-111-001" as UUID;
const NO2 = "111-111-111-111-002" as UUID;
const O3 = "111-111-111-111-003" as UUID;
const NOX_UPPER = "555-555-555-555-001" as UUID;
const NOX_LOWER = "555-555-555-555-002" as UUID;
const ODD_OX = "666-666-666-666-001" as UUID;
const C5 = "666-666-666-666-002" as UUID;
const REACTION = "333-333-333-333-001" as UUID;

/** Three species, one reaction in "odd-oxygen", and groups from the old data. */
const buildFamily = (): Family =>
  ({
    id: "111-111-111-111-000",
    name: "Family",
    description: "",
    isPublic: false,
    owner: { id: "999-999-999-999-999", username: "owner" },
    species: [
      { id: NO, name: "NO", description: null },
      { id: NO2, name: "NO2", description: null },
      { id: O3, name: "O3", description: null },
    ],
    phases: [],
    reactions: [
      {
        id: REACTION,
        name: "O3 + NO",
        description: null,
        type: "ARRHENIUS",
        attributes: {},
        reactants: [
          { speciesId: O3, coefficient: 1 },
          { speciesId: NO, coefficient: 1 },
        ],
        products: [{ speciesId: NO2, coefficient: 1 }],
        reactionGroupId: ODD_OX,
      },
    ],
    mechanisms: [],
    speciesGroups: [
      {
        id: NOX_LOWER,
        name: "NOx",
        description: "NO+NO2",
        sortOrder: 12,
        speciesIds: [NO2],
      },
      {
        id: NOX_UPPER,
        name: "NOX",
        description: "NO + NO2 + NO3 + N2O5 + HONO + HO2NO2",
        sortOrder: 11,
        speciesIds: [NO, NO2],
      },
    ],
    reactionGroups: [
      { id: C5, name: "C5", description: null, sortOrder: null },
      { id: ODD_OX, name: "odd-oxygen", description: null, sortOrder: 12 },
    ],
  }) as unknown as Family;

describe("group helpers", () => {
  it("sorts by the sort order, then by name, with no order last", () => {
    const family = buildFamily();
    expect(sortGroups(family.speciesGroups!).map((g) => g.name)).toEqual([
      "NOX",
      "NOx",
    ]);
    expect(sortGroups(family.reactionGroups!).map((g) => g.name)).toEqual([
      "odd-oxygen",
      "C5",
    ]);
  });

  it("compares names with their case", () => {
    const groups = buildFamily().speciesGroups!;
    expect(isGroupNameTaken(groups, "NOX")).toBe(true);
    expect(isGroupNameTaken(groups, " NOx ")).toBe(true);
    expect(isGroupNameTaken(groups, "nox")).toBe(false);
    // A group does not conflict with its own name.
    expect(isGroupNameTaken(groups, "NOX", NOX_UPPER)).toBe(false);
  });

  it("adds, removes, and sets the species of groups", () => {
    let family = addSpeciesToGroup(buildFamily(), NOX_LOWER, [NO, NO2]);
    expect(family.speciesGroups![0].speciesIds).toEqual([NO2, NO]);

    family = removeSpeciesFromGroup(family, NOX_UPPER, [NO]);
    expect(family.speciesGroups![1].speciesIds).toEqual([NO2]);

    family = setGroupsOfSpecies(family, O3, [NOX_UPPER]);
    expect(family.speciesGroups![1].speciesIds).toEqual([NO2, O3]);
    family = setGroupsOfSpecies(family, O3, []);
    expect(family.speciesGroups![1].speciesIds).toEqual([NO2]);

    family = removeSpeciesFromAllGroups(family, [NO2]);
    expect(family.speciesGroups!.map((g) => g.speciesIds)).toEqual([[NO], []]);
  });

  it("sets the group of reactions, and a deleted group leaves no group", () => {
    let family = setReactionGroup(buildFamily(), [REACTION], C5);
    expect(family.reactions[0].reactionGroupId).toBe(C5);

    family = deleteReactionGroups(family, [C5]);
    expect(family.reactionGroups!.map((g) => g.id)).toEqual([ODD_OX]);
    expect(family.reactions[0].reactionGroupId).toBeUndefined();
    expect(family.reactions).toHaveLength(1);

    family = deleteSpeciesGroups(family, [NOX_UPPER]);
    expect(family.speciesGroups!.map((g) => g.id)).toEqual([NOX_LOWER]);
    expect(family.species).toHaveLength(3);
  });
});

describe("group data", () => {
  it("sends the groups to the backend and reads them back", () => {
    const family = buildFamily();
    const api = frontendToAPIFamily(family);
    expect(api.speciesGroups).toHaveLength(2);
    expect(api.reactionGroups).toHaveLength(2);
    expect(api.reactions[0].reactionGroupId).toBe(ODD_OX);

    const back = apiToFrontendFamily(api);
    expect(back.speciesGroups).toEqual(family.speciesGroups);
    expect(back.reactionGroups).toEqual(family.reactionGroups);
    expect(back.reactions[0].reactionGroupId).toBe(ODD_OX);
  });

  it("reads a family without groups as a family with empty groups", () => {
    const api = frontendToAPIFamily(buildFamily());
    delete api.speciesGroups;
    delete api.reactionGroups;
    api.reactions[0].reactionGroupId = null;

    const back = apiToFrontendFamily(api);
    expect(back.speciesGroups).toEqual([]);
    expect(back.reactionGroups).toEqual([]);
    expect(back.reactions[0].reactionGroupId).toBeUndefined();
  });

  it("gives the groups of a copied family new ids and links", () => {
    const copy = cloneFamily(buildFamily());
    const copiedNo = copy.species.find((s) => s.name === "NO")!.id;
    const copiedNox = copy.speciesGroups!.find((g) => g.name === "NOX")!;
    const copiedOx = copy.reactionGroups!.find((g) => g.name === "odd-oxygen")!;

    expect(copiedNox.id).not.toBe(NOX_UPPER);
    expect(copiedNox.speciesIds).toContain(copiedNo);
    expect(copiedOx.id).not.toBe(ODD_OX);
    expect(copy.reactions[0].reactionGroupId).toBe(copiedOx.id);
  });
});

describe("group history", () => {
  it("shows the group of a reaction by name", () => {
    const resolver = createEntityNameResolver(buildFamily());
    const rows = computePropertyDiffs(
      JSON.stringify({ name: "R", reactionGroupId: ODD_OX }),
      JSON.stringify({ name: "R", reactionGroupId: null }),
      resolver,
    );
    expect(rows).toEqual([
      {
        key: "reactionGroupId",
        label: "Group",
        before: "odd-oxygen",
        after: "—",
      },
    ]);
  });

  it("lists the added and removed species of a species group", () => {
    const resolver = createEntityNameResolver(buildFamily());
    const changes = computeStructuralChanges(
      "SpeciesGroup",
      JSON.stringify({ speciesIds: [NO, NO2] }),
      JSON.stringify({ speciesIds: [NO2, O3] }),
      resolver,
    );
    expect(changes.addedSpecies).toEqual(["O3"]);
    expect(changes.removedSpecies).toEqual(["NO"]);
  });

  it("puts the group-only reaction changes into one item for each new group", () => {
    const entry = (
      n: number,
      before: object,
      after: object,
    ): import("../src/types/chemistryModels").ChangeEntry =>
      ({
        id: `e-${n}`,
        changeSetId: "cs",
        targetType: "Reaction",
        targetId: `r-${n}`,
        targetName: `R${n}`,
        action: "Updated",
        before: JSON.stringify(before),
        after: JSON.stringify(after),
      }) as never;
    const items = groupChangeEntries([
      entry(
        1,
        { name: "R1", reactionGroupId: null },
        { name: "R1", reactionGroupId: C5 },
      ),
      entry(
        2,
        { name: "R2", reactionGroupId: ODD_OX },
        { name: "R2", reactionGroupId: C5 },
      ),
      entry(
        3,
        { name: "R3", reactionGroupId: C5 },
        { name: "R3", reactionGroupId: null },
      ),
      entry(
        4,
        { name: "R4", reactionGroupId: null },
        { name: "R4 new", reactionGroupId: C5 },
      ),
    ]);

    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      kind: "group",
      action: "Updated",
      reactionGroupId: C5,
    });
    expect(items[0].kind === "group" && items[0].entries).toHaveLength(2);
    expect(items[1]).toMatchObject({ kind: "group", reactionGroupId: null });
    // A rename with the group change is a normal reaction update.
    expect(items[2]).toMatchObject({ kind: "single" });
  });

  it("labels the group target types", () => {
    expect(formatTargetType("SpeciesGroup")).toBe("Species Group");
    expect(formatTargetType("ReactionGroup")).toBe("Reaction Group");
    expect(formatTargetType("Species")).toBe("Species");
  });
});

/** Selects the row whose first data cell starts with this text. */
const selectRow = (text: string, container: HTMLElement = document.body) => {
  const row = within(container)
    .getAllByRole("row")
    .find((element) =>
      within(element).queryByRole("gridcell", { name: new RegExp(`^${text}`) }),
    );
  if (!row) throw new Error(`No row ${text}`);
  fireEvent.click(within(row).getByRole("checkbox", { name: "Select row" }));
};

const renderView = (view: React.ReactElement) =>
  render(<CustomThemeProvider>{view}</CustomThemeProvider>);

describe("GroupsView", () => {
  afterEach(cleanup);

  it("shows the groups in their sort order with their counts", () => {
    renderView(<GroupsView family={buildFamily()} updateFamily={vi.fn()} />);

    const grids = screen.getAllByRole("grid");
    const speciesRows = within(grids[0]).getAllByRole("row").slice(1);
    expect(speciesRows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("NOX"),
      expect.stringContaining("NOx"),
    ]);
    // NOX has 2 species. odd-oxygen has 1 reaction, and C5 has none.
    expect(speciesRows[0]).toHaveTextContent("2");
    const reactionRows = within(grids[1]).getAllByRole("row").slice(1);
    expect(reactionRows[0]).toHaveTextContent(/odd-oxygen.*1/);
    expect(reactionRows[1]).toHaveTextContent(/C5.*0/);
  });

  it("creates a species group, and refuses a name that is used", () => {
    const updateFamily = vi.fn();
    renderView(
      <GroupsView family={buildFamily()} updateFamily={updateFamily} />,
    );

    fireEvent.click(screen.getByTestId("add-species-group-button"));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "NOX" },
    });
    fireEvent.click(screen.getByTestId("save-group-button"));
    expect(
      screen.getByText("Another species group has this name."),
    ).toBeTruthy();
    expect(updateFamily).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "VOC" },
    });
    fireEvent.change(screen.getByLabelText("Sort Order"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByTestId("save-group-button"));

    const updated: Family = updateFamily.mock.calls[0][0];
    const voc = updated.speciesGroups!.find((g) => g.name === "VOC");
    expect(voc).toMatchObject({ sortOrder: 1, speciesIds: [] });
    expect(updated.speciesGroups).toHaveLength(3);
  });

  it("deletes a reaction group and leaves its reaction with no group", () => {
    const updateFamily = vi.fn();
    renderView(
      <GroupsView family={buildFamily()} updateFamily={updateFamily} />,
    );

    selectRow("odd-oxygen", screen.getAllByRole("grid")[1]);
    fireEvent.click(screen.getByTestId("delete-reaction-groups-button"));
    expect(
      screen.getByText(/1 reaction is in them\. Those reactions stay/),
    ).toBeTruthy();
    fireEvent.click(screen.getByTestId("confirm-action"));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(updated.reactionGroups!.map((g) => g.name)).toEqual(["C5"]);
    expect(updated.reactions[0].reactionGroupId).toBeUndefined();
  });

  it("has no add or delete buttons when it is read-only", () => {
    renderView(
      <GroupsView family={buildFamily()} updateFamily={vi.fn()} readOnly />,
    );
    expect(screen.queryByTestId("add-species-group-button")).toBeNull();
    expect(screen.queryByTestId("delete-reaction-groups-button")).toBeNull();
  });
});

describe("group columns and bulk actions", () => {
  afterEach(cleanup);

  it("shows the groups of each species and adds species to a group", () => {
    const updateFamily = vi.fn();
    renderView(
      <SpeciesView family={buildFamily()} updateFamily={updateFamily} />,
    );

    expect(screen.getByRole("columnheader", { name: "Groups" })).toBeTruthy();
    const no2Row = screen
      .getAllByRole("row")
      .find((row) => within(row).queryByRole("gridcell", { name: "NO2" }))!;
    expect(no2Row).toHaveTextContent(/NOX.*NOx/);

    selectRow("O3");
    fireEvent.click(screen.getByTestId("add-to-species-group-button"));
    fireEvent.click(screen.getByRole("menuitem", { name: "NOx" }));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(
      updated.speciesGroups!.find((g) => g.id === NOX_LOWER)!.speciesIds,
    ).toEqual([NO2, O3]);
  });

  it("offers only the groups of the selected species to remove", () => {
    const updateFamily = vi.fn();
    renderView(
      <SpeciesView family={buildFamily()} updateFamily={updateFamily} />,
    );

    selectRow("NO$");
    fireEvent.click(screen.getByTestId("remove-from-species-group-button"));
    expect(screen.queryByRole("menuitem", { name: "NOx" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "NOX" }));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(
      updated.speciesGroups!.find((g) => g.id === NOX_UPPER)!.speciesIds,
    ).toEqual([NO2]);
  });

  it("removes a deleted species from its groups", () => {
    const updateFamily = vi.fn();
    renderView(
      <SpeciesView family={buildFamily()} updateFamily={updateFamily} />,
    );

    selectRow("NO2");
    fireEvent.click(screen.getByTestId("delete-species-button"));
    fireEvent.click(screen.getByTestId("confirm-action"));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(updated.speciesGroups!.map((g) => g.speciesIds)).toEqual([[], [NO]]);
  });

  it("shows the group of each reaction and sets the group of reactions", () => {
    const updateFamily = vi.fn();
    renderView(
      <ReactionsView family={buildFamily()} updateFamily={updateFamily} />,
    );

    expect(screen.getByRole("columnheader", { name: "Group" })).toBeTruthy();
    expect(screen.getByRole("gridcell", { name: "odd-oxygen" })).toBeTruthy();

    selectRow("odd-oxygen");
    fireEvent.click(screen.getByTestId("set-reaction-group-button"));
    fireEvent.click(screen.getByRole("menuitem", { name: "No group" }));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(updated.reactions[0].reactionGroupId).toBeUndefined();
  });
});

describe("group pickers in the editors", () => {
  afterEach(cleanup);

  it("removes a species from a group in the species editor", () => {
    const updateFamily = vi.fn();
    renderView(
      <SpeciesView family={buildFamily()} updateFamily={updateFamily} />,
    );

    selectRow("NO$");
    fireEvent.click(screen.getByTestId("edit-species-button"));
    const dialog = screen.getByRole("menu");
    const chip = within(dialog)
      .getByText("NOX")
      .closest(".MuiChip-root") as HTMLElement;
    fireEvent.click(chip.querySelector(".MuiChip-deleteIcon")!);
    fireEvent.click(within(dialog).getByTestId("save-species-changes"));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(
      updated.speciesGroups!.find((g) => g.id === NOX_UPPER)!.speciesIds,
    ).toEqual([NO2]);
  });

  it("sets the group in the reaction editor", () => {
    const updateFamily = vi.fn();
    renderView(
      <ReactionsView family={buildFamily()} updateFamily={updateFamily} />,
    );

    selectRow("odd-oxygen");
    fireEvent.click(screen.getByTestId("edit-reaction-button"));
    const field = screen.getByTestId("reaction-group-select");
    fireEvent.mouseDown(within(field).getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: "C5" }));
    fireEvent.click(screen.getByTestId("save-reaction-changes"));

    const updated: Family = updateFamily.mock.calls[0][0];
    expect(updated.reactions[0].reactionGroupId).toBe(C5);
  });
});

describe("species of a group in the group editor", () => {
  afterEach(cleanup);

  /**
   * Opens the editor of the NOx group, which contains NO2. The row stays
   * selected after the editor closes, so only the first open selects it.
   */
  const openNox = (select: boolean) => {
    if (select) selectRow("NOx", screen.getAllByRole("grid")[0]);
    fireEvent.click(screen.getByTestId("edit-species-group-button"));
    return screen.getByRole("menu");
  };

  it("selects all species and then none with the header checkbox", () => {
    const updateFamily = vi.fn();
    renderView(
      <GroupsView family={buildFamily()} updateFamily={updateFamily} />,
    );

    let dialog = openNox(true);
    // The table has only the Species column, with no phase values.
    expect(within(dialog).queryByText(/Diffusion coefficient/)).toBeNull();
    expect(within(dialog).getByText("Only species in this group")).toBeTruthy();
    expect(
      within(dialog).queryByRole("button", { name: /columns/i }),
    ).toBeNull();

    // Some species are selected, so the first click selects none, and the
    // second click selects all.
    fireEvent.click(
      within(dialog).getByRole("checkbox", { name: "Unselect all rows" }),
    );
    fireEvent.click(
      within(dialog).getByRole("checkbox", { name: "Select all rows" }),
    );
    fireEvent.click(within(dialog).getByTestId("save-group-button"));
    let updated: Family = updateFamily.mock.calls[0][0];
    expect(
      [
        ...updated.speciesGroups!.find((g) => g.id === NOX_LOWER)!.speciesIds,
      ].sort(),
    ).toEqual([NO, NO2, O3].sort());

    dialog = openNox(false);
    fireEvent.click(
      within(dialog).getByRole("checkbox", { name: "Unselect all rows" }),
    );
    fireEvent.click(within(dialog).getByTestId("save-group-button"));
    updated = updateFamily.mock.calls[1][0];
    expect(
      updated.speciesGroups!.find((g) => g.id === NOX_LOWER)!.speciesIds,
    ).toEqual([]);
  });
});
