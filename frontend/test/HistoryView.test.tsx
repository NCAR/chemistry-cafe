import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  HISTORY_PAGE_SIZE,
  HistoryView,
} from "../src/components/familyEditor/HistoryView";
import { ChangeSet, Family } from "../src/types/chemistryModels";
import * as GetMethods from "../src/API/API_GetMethods";
import { UUID } from "crypto";

vi.mock("../src/API/API_GetMethods");

describe("HistoryView", () => {
  const familyId = "00000000-0000-0000-0000-000000000001" as UUID;
  const mockFamily: Family = {
    id: familyId,
    name: "Test Family",
    description: "Test description",
    isPublic: true,
    owner: {
      id: "00000000-0000-0000-0000-000000000010" as UUID,
      username: "owner",
      role: "none",
    },
    mechanisms: [],
    species: [],
    reactions: [],
    phases: [],
  };

  const mockChangeSets: ChangeSet[] = [
    {
      id: "cs-1",
      familyId,
      userId: "u-1" as UUID,
      timestamp: "2026-11-10T12:00:00Z",
      note: "Initial mechanism setup",
      user: {
        id: "u-1" as UUID,
        username: "alice",
        role: "none",
      },
      entries: [
        {
          id: "e-1",
          changeSetId: "cs-1",
          targetType: "Species",
          targetId: "sp-1" as UUID,
          targetName: "O3",
          action: "Added",
          before: null,
          after: JSON.stringify({ name: "O3", description: "Ozone" }),
        },
        {
          id: "e-2",
          changeSetId: "cs-1",
          targetType: "Reaction",
          targetId: "rx-1" as UUID,
          targetName: "O3 -> O2 + O",
          action: "Added",
          before: null,
          after: JSON.stringify({ name: "O3 -> O2 + O", type: "PHOTOLYSIS" }),
        },
      ],
    },
    {
      id: "cs-2",
      familyId,
      userId: "u-2" as UUID,
      timestamp: "2026-11-10T13:00:00Z",
      note: "Updated family properties",
      user: {
        id: "u-2" as UUID,
        username: "bob",
        role: "admin",
      },
      entries: [
        {
          id: "e-3",
          changeSetId: "cs-2",
          targetType: "Family",
          targetId: familyId,
          targetName: "Test Family",
          action: "Updated",
          before: JSON.stringify({ name: "Old Family Name" }),
          after: JSON.stringify({ name: "Test Family" }),
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and displays change sets with user, note, and entries", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(mockChangeSets);

    render(<HistoryView family={mockFamily} />);

    expect(screen.getByText("Audit History")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Initial mechanism setup/)).toBeInTheDocument();
      expect(screen.getByText(/Updated family properties/)).toBeInTheDocument();
      expect(screen.getByText("alice")).toBeInTheDocument();
      expect(screen.getByText("bob")).toBeInTheDocument();
    });

    expect(screen.getByText("1 species added")).toBeInTheDocument();
    expect(screen.getByText("+ O3")).toBeInTheDocument();
    expect(screen.getByText("1 reaction added")).toBeInTheDocument();
    expect(screen.getByText("+ O3 -> O2 + O")).toBeInTheDocument();
    expect(screen.getByText("+2 Added")).toBeInTheDocument();
  });

  it("renders empty state when there are no change sets", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue([]);

    render(<HistoryView family={mockFamily} />);

    await waitFor(() => {
      expect(
        screen.getByText(/No change sets recorded yet/),
      ).toBeInTheDocument();
    });
  });

  it("displays error message when getFamilyHistory fails", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockRejectedValue(
      new Error("Network error"),
    );

    render(<HistoryView family={mockFamily} />);

    await waitFor(() => {
      expect(
        screen.getByText(
          /Unable to load history. Ensure you have owner or contributor access./,
        ),
      ).toBeInTheDocument();
    });
  });

  it("filters entries by search query", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(mockChangeSets);

    render(<HistoryView family={mockFamily} />);

    await waitFor(() => {
      expect(screen.getByText("+ O3")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/e.g. O3, rate constant/i);
    fireEvent.change(searchInput, { target: { value: "reaction" } });

    await waitFor(() => {
      expect(screen.getByText("+ O3 -> O2 + O")).toBeInTheDocument();
      expect(screen.queryByText("+ O3")).not.toBeInTheDocument();
    });
  });

  /** A change set with only a note, as the legacy seed makes from the old log. */
  const noteOnly = (index: number, note: string): ChangeSet => ({
    id: `log-${index}`,
    familyId,
    userId: "u-1" as UUID,
    timestamp: new Date(Date.UTC(2020, 0, 1) - index * 60000).toISOString(),
    note,
    user: { id: "u-1" as UUID, username: "alice", role: "none" },
    entries: [],
  });

  it("shows a change set with only a note, and finds it by its note", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue([
      ...mockChangeSets,
      noteOnly(0, "From :TS4, Delete [O1D_COF2]"),
    ]);

    render(<HistoryView family={mockFamily} />);

    expect(
      await screen.findByText("From :TS4, Delete [O1D_COF2]"),
    ).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/e.g. O3, rate constant/i);
    fireEvent.change(searchInput, { target: { value: "o1d_cof2" } });

    await waitFor(() => {
      expect(screen.queryByText("+ O3")).not.toBeInTheDocument();
      expect(
        screen.getByText("From :TS4, Delete [O1D_COF2]"),
      ).toBeInTheDocument();
    });
  });

  it("shows the change sets one page at a time", async () => {
    const count = HISTORY_PAGE_SIZE + 5;
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(
      Array.from({ length: count }, (_, i) => noteOnly(i, `Old change ${i}`)),
    );

    render(<HistoryView family={mockFamily} />);

    expect(await screen.findByText("Old change 0")).toBeInTheDocument();
    expect(
      screen.queryByText(`Old change ${HISTORY_PAGE_SIZE}`),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("history-show-more"));

    expect(screen.getByText(`Old change ${count - 1}`)).toBeInTheDocument();
    expect(screen.queryByTestId("history-show-more")).not.toBeInTheDocument();
  });

  it("refreshes change history when refresh button is clicked", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(mockChangeSets);

    render(<HistoryView family={mockFamily} />);

    await waitFor(() => {
      expect(screen.getByText("+ O3")).toBeInTheDocument();
    });

    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    fireEvent.click(refreshButton);

    expect(GetMethods.getFamilyHistory).toHaveBeenCalledTimes(2);
  });

  it("displays mechanism structural changes showing added and removed items instead of GUIDs", async () => {
    const mechanismChangeSets: ChangeSet[] = [
      {
        id: "cs-mech",
        familyId,
        userId: "u-1" as UUID,
        timestamp: "2026-11-10T12:00:00Z",
        user: { id: "u-1" as UUID, username: "alice", role: "none" },
        entries: [
          {
            id: "e-m1",
            changeSetId: "cs-mech",
            targetType: "Mechanism",
            targetId: "m-1" as UUID,
            targetName: "Tropospheric Cycle",
            action: "Updated",
            before: JSON.stringify({
              id: "m-1",
              name: "Tropospheric Cycle",
              reactionIds: ["rx-old"],
              speciesIds: [],
              phaseIds: ["ph-1"],
            }),
            after: JSON.stringify({
              id: "m-1",
              name: "Tropospheric Cycle",
              reactionIds: ["rx-new"],
              speciesIds: ["sp-1"],
              phaseIds: ["ph-1"],
            }),
          },
        ],
      },
    ];

    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(
      mechanismChangeSets,
    );

    const familyWithItems: Family = {
      ...mockFamily,
      species: [
        { id: "sp-1" as UUID, name: "O3", description: "" },
        { id: "sp-2" as UUID, name: "O2", description: "" },
      ],
      reactions: [
        {
          id: "rx-new" as UUID,
          name: "New Photolysis",
          type: "PHOTOLYSIS",
          reactants: [{ speciesId: "sp-1" as UUID, coefficient: 1 }],
          products: [{ speciesId: "sp-2" as UUID, coefficient: 1 }],
          attributes: {},
        } as any,
        {
          id: "rx-old" as UUID,
          name: "Old Photolysis",
          type: "PHOTOLYSIS",
          reactants: [{ speciesId: "sp-2" as UUID, coefficient: 1 }],
          products: [],
          attributes: {},
        } as any,
      ],
      phases: [
        {
          id: "ph-1" as UUID,
          name: "Gas Phase",
          description: "",
          speciesIds: [],
        },
      ],
    };

    render(<HistoryView family={familyWithItems} />);

    await waitFor(() => {
      expect(screen.getByText("Tropospheric Cycle")).toBeInTheDocument();
      expect(screen.getByText("Reactions Added:")).toBeInTheDocument();
      expect(screen.getByText("+ New Photolysis")).toBeInTheDocument();
      expect(screen.getByText("Reactions Removed:")).toBeInTheDocument();
      expect(screen.getByText("- Old Photolysis")).toBeInTheDocument();
      expect(screen.getByText("Species Added:")).toBeInTheDocument();
      expect(screen.getByText("+ O3")).toBeInTheDocument();
    });

    // Equation arrow should be rendered for New Photolysis
    expect(screen.getAllByText(/→/).length).toBeGreaterThan(0);

    // Should NOT show raw GUIDs in the document text
    expect(screen.queryByText(/rx-new/)).not.toBeInTheDocument();
    expect(screen.queryByText(/rx-old/)).not.toBeInTheDocument();
  });

  it("allows collapsing and re-expanding the first default-expanded items via the chevron button", async () => {
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(mockChangeSets);

    render(<HistoryView family={mockFamily} />);

    await waitFor(() => {
      expect(screen.getByText("+ O3")).toBeInTheDocument();
    });

    // Both of the first two change sets are expanded by default
    const collapseButtons = screen.getAllByRole("button", {
      name: /collapse change set/i,
    });
    expect(collapseButtons).toHaveLength(2);
    expect(collapseButtons[0]).toHaveAttribute("aria-expanded", "true");

    // Clicking the chevron IconButton should collapse (not double-toggle back open)
    fireEvent.click(collapseButtons[0]);

    await waitFor(() => {
      const expandButtons = screen.getAllByRole("button", {
        name: /expand change set/i,
      });
      expect(expandButtons).toHaveLength(1);
      expect(expandButtons[0]).toHaveAttribute("aria-expanded", "false");
    });

    // Clicking the chevron again should re-expand
    fireEvent.click(screen.getByRole("button", { name: /expand change set/i }));

    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: /collapse change set/i }),
      ).toHaveLength(2);
      expect(screen.getByText("+ O3")).toBeInTheDocument();
    });
  });

  it("consolidates multiple added species and reactions in the same save", async () => {
    const bulkSpeciesEntries = Array.from({ length: 22 }, (_, i) => ({
      id: `sp-entry-${i}` as UUID,
      changeSetId: "cs-bulk" as UUID,
      targetType: "Species" as const,
      targetId: `sp-${i}` as UUID,
      targetName: `SP_${i + 1}`,
      action: "Added" as const,
      before: null,
      after: JSON.stringify({ name: `SP_${i + 1}` }),
    }));

    const bulkReactionEntries = [
      {
        id: "rx-entry-1" as UUID,
        changeSetId: "cs-bulk" as UUID,
        targetType: "Reaction" as const,
        targetId: "rx-1" as UUID,
        targetName: "R1",
        action: "Added" as const,
        before: null,
        after: JSON.stringify({
          name: "R1",
          reactants: [{ speciesId: "sp-0", coefficient: 1 }],
          products: [{ speciesId: "sp-1", coefficient: 1 }],
        }),
      },
      {
        id: "rx-entry-2" as UUID,
        changeSetId: "cs-bulk" as UUID,
        targetType: "Reaction" as const,
        targetId: "rx-2" as UUID,
        targetName: "R2",
        action: "Added" as const,
        before: null,
        after: JSON.stringify({
          name: "R2",
          reactants: [{ speciesId: "sp-1", coefficient: 1 }],
          products: [{ speciesId: "sp-2", coefficient: 1 }],
        }),
      },
    ];

    const bulkChangeSet: ChangeSet[] = [
      {
        id: "cs-bulk" as UUID,
        familyId,
        userId: "u-1" as UUID,
        timestamp: "2026-11-10T14:00:00Z",
        note: "Bulk import",
        user: { id: "u-1" as UUID, username: "alice", role: "none" },
        entries: [...bulkSpeciesEntries, ...bulkReactionEntries],
      },
    ];

    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(bulkChangeSet);

    render(<HistoryView family={mockFamily} />);

    await waitFor(() => {
      expect(screen.getByText("22 species added")).toBeInTheDocument();
      expect(screen.getByText("2 reactions added")).toBeInTheDocument();
    });

    // First 20 species are shown initially, remaining 2 hidden behind "Show all (22)"
    expect(screen.getByText("+ SP_1")).toBeInTheDocument();
    expect(screen.getByText("+ SP_20")).toBeInTheDocument();
    expect(screen.queryByText("+ SP_21")).not.toBeInTheDocument();

    // Consolidated reactions show names and equations
    expect(screen.getByText("+ R1")).toBeInTheDocument();
    expect(screen.getByText("+ R2")).toBeInTheDocument();

    // Expanding shows the rest of the species
    fireEvent.click(screen.getByRole("button", { name: /show all \(22\)/i }));

    await waitFor(() => {
      expect(screen.getByText("+ SP_21")).toBeInTheDocument();
      expect(screen.getByText("+ SP_22")).toBeInTheDocument();
    });
  });

  it("shows one card for the reactions that a save moved to a group", async () => {
    const groupId = "00000000-0000-0000-0000-0000000000c5";
    const family: Family = {
      ...mockFamily,
      reactionGroups: [{ id: groupId as UUID, name: "C5", description: null }],
    };
    const groupOnly = (n: number) => ({
      id: `rx-entry-${n}` as UUID,
      changeSetId: "cs-group" as UUID,
      targetType: "Reaction" as const,
      targetId: `rx-${n}` as UUID,
      targetName: `R${n}`,
      action: "Updated" as const,
      before: JSON.stringify({ name: `R${n}`, reactionGroupId: null }),
      after: JSON.stringify({ name: `R${n}`, reactionGroupId: groupId }),
    });
    const changeSets: ChangeSet[] = [
      {
        id: "cs-group" as UUID,
        familyId,
        userId: "u-1" as UUID,
        timestamp: "2026-11-10T15:00:00Z",
        note: null,
        user: { id: "u-1" as UUID, username: "alice", role: "none" },
        entries: [
          groupOnly(1),
          groupOnly(2),
          groupOnly(3),
          // A rename and a group change stays a separate entry.
          {
            ...groupOnly(4),
            after: JSON.stringify({ name: "R4 new", reactionGroupId: groupId }),
          },
        ],
      },
    ];
    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(changeSets);

    render(<HistoryView family={family} />);

    await waitFor(() => {
      expect(
        screen.getByText('3 reactions moved to the group "C5"'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("R1")).toBeInTheDocument();
    expect(screen.getByText("R3")).toBeInTheDocument();
    // R4 is a separate entry, which shows its rename.
    expect(screen.getAllByText("R4 new").length).toBeGreaterThan(0);
  });

  it("does not display reaction GUIDs when reactions have no name", async () => {
    const rxnGuid1 = "11111111-2222-3333-4444-555555555555" as UUID;
    const rxnGuid2 = "66666666-7777-8888-9999-aaaaaaaaaaaa" as UUID;
    const sp1 = "00000000-0000-0000-0000-000000000101" as UUID;
    const sp2 = "00000000-0000-0000-0000-000000000102" as UUID;

    const familyWithSpecies: Family = {
      ...mockFamily,
      species: [
        { id: sp1, name: "O3", description: "" },
        { id: sp2, name: "O2", description: "" },
      ],
    };

    const unnamedReactionChangeSets: ChangeSet[] = [
      {
        id: "cs-unnamed-bulk" as UUID,
        familyId,
        userId: "u-1" as UUID,
        timestamp: "2026-11-10T15:00:00Z",
        user: { id: "u-1" as UUID, username: "alice", role: "none" },
        entries: [
          {
            id: "e-u1" as UUID,
            changeSetId: "cs-unnamed-bulk" as UUID,
            targetType: "Reaction",
            targetId: rxnGuid1,
            targetName: "",
            action: "Added",
            before: null,
            after: JSON.stringify({
              name: "",
              reactants: [{ speciesId: sp1, coefficient: 1 }],
              products: [{ speciesId: sp2, coefficient: 1 }],
            }),
          },
          {
            id: "e-u2" as UUID,
            changeSetId: "cs-unnamed-bulk" as UUID,
            targetType: "Reaction",
            targetId: rxnGuid2,
            targetName: "",
            action: "Added",
            before: null,
            after: JSON.stringify({
              name: "",
              reactants: [{ speciesId: sp2, coefficient: 1 }],
              products: [{ speciesId: sp1, coefficient: 1 }],
            }),
          },
        ],
      },
      {
        id: "cs-unnamed-single" as UUID,
        familyId,
        userId: "u-1" as UUID,
        timestamp: "2026-11-10T16:00:00Z",
        user: { id: "u-1" as UUID, username: "alice", role: "none" },
        entries: [
          {
            id: "e-u3" as UUID,
            changeSetId: "cs-unnamed-single" as UUID,
            targetType: "Reaction",
            targetId: rxnGuid1,
            targetName: "",
            action: "Updated",
            before: JSON.stringify({
              name: "",
              description: "old",
              reactants: [{ speciesId: sp1, coefficient: 1 }],
              products: [{ speciesId: sp2, coefficient: 1 }],
            }),
            after: JSON.stringify({
              name: "",
              description: "new",
              reactants: [{ speciesId: sp1, coefficient: 1 }],
              products: [{ speciesId: sp2, coefficient: 1 }],
            }),
          },
        ],
      },
    ];

    vi.mocked(GetMethods.getFamilyHistory).mockResolvedValue(
      unnamedReactionChangeSets,
    );

    render(<HistoryView family={familyWithSpecies} />);

    await waitFor(() => {
      expect(screen.getByText("2 reactions added")).toBeInTheDocument();
      expect(screen.getAllByText(/→/).length).toBeGreaterThanOrEqual(3);
    });

    expect(
      screen.queryByText(new RegExp(rxnGuid1, "i")),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(new RegExp(rxnGuid2, "i")),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/11111111/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/66666666/i)).not.toBeInTheDocument();
  });
});
