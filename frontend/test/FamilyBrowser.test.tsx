import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { familyToSummary } from "../src/helpers/familySummary";
import FamilyBrowser from "../src/components/FamilyBrowser";
import { useAuth } from "../src/components/AuthContext";
import { Family } from "../types/chemistryModels";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";

vi.mock("../src/components/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const mockFamily: Family = {
  id: "fam-1" as any,
  name: "Shared Family",
  description: "A shared family description",
  isPublic: false,
  owner: {
    id: "owner-1" as any,
    username: "OwnerUser",
    role: "None",
  },
  contributorIds: ["contributor-1" as any],
  species: [
    {
      id: "spec-1" as any,
      name: "NO2",
      description: null,
    },
  ],
  reactions: [
    {
      id: "rxn-1" as any,
      name: "NO2 photolysis",
      type: "PHOTOLYSIS",
      description: "NO2 + hv -> NO + O",
      reactants: [],
      products: [],
      attributes: {},
    },
  ],
  phases: [],
  mechanisms: [
    {
      id: "mech-1" as any,
      name: "Tropospheric Mechanism",
      description: "Standard tropospheric chemistry",
      familyId: "fam-1" as any,
      speciesIds: ["spec-1" as any],
      reactionIds: ["rxn-1" as any],
      phaseIds: [],
      verified: true,
      verifiedDate: "2026-11-04T12:00:00Z",
      otherProperties: {},
    },
  ],
  verifiedVersions: [
    {
      id: "ver-0" as any,
      familyId: "fam-1" as any,
      familyVersionId: "fver-0" as any,
      sourceMechanismId: "mech-1" as any,
      mechanismId: "mech-1-copy" as any,
      name: "Tropospheric-v1",
      verifiedDate: "2026-11-04T12:00:00Z",
      verifierId: "verifier-1" as any,
      verifierUsername: "b.okafor",
      isDeprecated: false,
      isArchived: false,
    },
  ],
  isInDatabase: true,
};

const mockSummary = familyToSummary(mockFamily);

describe("FamilyBrowser Component", () => {
  it("Shows Contributor chip and Open button for contributor", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "contributor-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[mockSummary]}
          onOpenFamily={vi.fn()}
          onCloneFamily={vi.fn()}
        />
      </CustomThemeProvider>,
    );

    expect(screen.getByText("Shared Family")).toBeTruthy();
    expect(screen.getByText("Contributor")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Open Shared Family/i }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Edit a copy/i })).toBeTruthy();
  });

  it("Shows View and Edit a copy buttons for non-contributor non-owner, and View opens family", () => {
    const onOpen = vi.fn();
    const onClone = vi.fn();
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "stranger-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[mockSummary]}
          onOpenFamily={onOpen}
          onCloneFamily={onClone}
        />
      </CustomThemeProvider>,
    );

    expect(screen.getByText("Shared Family")).toBeTruthy();
    expect(screen.queryByText("Contributor")).toBeFalsy();
    expect(
      screen.queryByRole("button", { name: /Open Shared Family/i }),
    ).toBeFalsy();

    const viewButton = screen.getByRole("button", {
      name: /View Shared Family/i,
    });
    expect(viewButton).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Edit a copy of Shared Family/i }),
    ).toBeTruthy();

    fireEvent.click(viewButton);
    expect(onOpen).toHaveBeenCalledWith(mockSummary);
  });

  it("Renders View and Edit a copy for mechanisms when viewing a non-owned family", () => {
    const onEditMechanism = vi.fn();
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "stranger-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[mockSummary]}
          onEditMechanism={onEditMechanism}
        />
      </CustomThemeProvider>,
    );

    // Expand family
    const card = screen.getByRole("button", {
      name: /Open family Shared Family/i,
    });
    fireEvent.click(card);

    const viewMechButton = screen.getByRole("button", {
      name: /View Tropospheric Mechanism/i,
    });
    expect(viewMechButton).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: /Edit a copy of Tropospheric Mechanism/i,
      }),
    ).toBeTruthy();

    fireEvent.click(viewMechButton);
    expect(onEditMechanism).toHaveBeenCalledWith(
      mockSummary,
      mockSummary.mechanisms[0],
    );
  });

  it("Shows Open button without Contributor chip for owner", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "owner-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[mockSummary]}
          onOpenFamily={vi.fn()}
          onCloneFamily={vi.fn()}
        />
      </CustomThemeProvider>,
    );

    expect(screen.getByText("Shared Family")).toBeTruthy();
    expect(screen.queryByText("Contributor")).toBeFalsy();
    expect(
      screen.getByRole("button", { name: /Open Shared Family/i }),
    ).toBeTruthy();
  });

  it("Toggles family expansion and renders mechanism row with verified date, Export, and Edit", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "owner-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[mockSummary]}
          onOpenFamily={vi.fn()}
          onCloneFamily={vi.fn()}
          loadFamily={() => Promise.resolve(mockFamily)}
        />
      </CustomThemeProvider>,
    );

    // Click on row to open
    const card = screen.getByRole("button", {
      name: /Open family Shared Family/i,
    });
    fireEvent.click(card);

    // Verify mechanism row details
    expect(screen.getByText("Tropospheric Mechanism")).toBeTruthy();
    expect(screen.getByText("1 reaction")).toBeTruthy();
    expect(
      screen.getByText("1 verified version, newest Nov 4, 2026"),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Export mechanism/i }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Edit Tropospheric Mechanism/i }),
    ).toBeTruthy();
  });

  it("Loads the full family when the user opens the export dialog", async () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "owner-1", role: "None" },
    });
    const loadFamily = vi.fn(() => Promise.resolve(mockFamily));

    render(
      <CustomThemeProvider>
        <FamilyBrowser families={[mockSummary]} loadFamily={loadFamily} />
      </CustomThemeProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Open family Shared Family/i }),
    );
    expect(loadFamily).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Export mechanism/i }));

    await waitFor(() =>
      expect(screen.getByTestId("export-download")).toBeEnabled(),
    );
    expect(loadFamily).toHaveBeenCalledTimes(1);
    expect(loadFamily).toHaveBeenCalledWith(mockSummary);
  });

  it("Hides the Export button when the browser cannot load the family", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "owner-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser families={[mockSummary]} />
      </CustomThemeProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Open family Shared Family/i }),
    );

    expect(screen.getByText("Tropospheric Mechanism")).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: /Export mechanism/i,
      }),
    ).toBeNull();
  });

  it("Displays verified badge on mechanism when verified without replacing mechanism name", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "stranger-1", role: "None" },
    });

    const familyWithVerifiedVersion: Family = {
      ...mockFamily,
      mechanisms: [
        {
          id: "mech-draft-id" as any,
          name: "Tropospheric Mechanism",
          description: "Tropospheric chemistry",
          familyId: "fam-1" as any,
          speciesIds: ["spec-1" as any],
          reactionIds: ["rxn-1" as any],
          phaseIds: [],
          verified: true,
          verifiedDate: "2026-11-08T12:00:00Z",
          verifiedBy: "b.okafor",
        },
      ],
      verifiedVersions: [
        {
          id: "ver-1" as any,
          familyId: "fam-1" as any,
          familyVersionId: "fver-1" as any,
          sourceMechanismId: "mech-draft-id" as any,
          mechanismId: "mech-verified-copy-id" as any,
          name: "Verified-Tropospheric-v1",
          notes: "Scientifically vetted",
          verifiedDate: "2026-11-08T12:00:00Z",
          verifierId: "verifier-1" as any,
          verifierUsername: "b.okafor",
          isDeprecated: false,
          isArchived: false,
        },
      ],
    };

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[familyToSummary(familyWithVerifiedVersion)]}
        />
      </CustomThemeProvider>,
    );

    // Expand family dropdown
    fireEvent.click(
      screen.getByRole("button", { name: /Open family Shared Family/i }),
    );

    // The mechanism maintains its own identity and shows the verified badge
    expect(screen.getByText("Tropospheric Mechanism")).toBeTruthy();
    expect(
      screen.getByText("1 verified version, newest Nov 8, 2026"),
    ).toBeTruthy();
  });

  it("Counts the verified versions of a changed mechanism, and hides archived versions", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "stranger-1", role: "None" },
    });
    const version = mockFamily.verifiedVersions![0];
    const changedFamily: Family = {
      ...mockFamily,
      mechanisms: [{ ...mockFamily.mechanisms[0], verified: false }],
      verifiedVersions: [
        version,
        {
          ...version,
          id: "ver-2" as any,
          verifiedDate: "2026-12-01T12:00:00Z",
          isDeprecated: true,
        },
        {
          ...version,
          id: "ver-3" as any,
          verifiedDate: "2026-12-10T12:00:00Z",
          isArchived: true,
        },
      ],
    };

    render(
      <CustomThemeProvider>
        <FamilyBrowser families={[familyToSummary(changedFamily)]} />
      </CustomThemeProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Open family Shared Family/i }),
    );

    expect(
      screen.getByText("2 verified versions, newest Dec 1, 2026"),
    ).toBeTruthy();
  });

  it("Shows no verified versions when a mechanism has none", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { id: "stranger-1", role: "None" },
    });

    render(
      <CustomThemeProvider>
        <FamilyBrowser
          families={[familyToSummary({ ...mockFamily, verifiedVersions: [] })]}
        />
      </CustomThemeProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Open family Shared Family/i }),
    );

    expect(screen.getByText("No verified versions")).toBeTruthy();
  });
});
