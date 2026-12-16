import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import axios from "axios";
import userEvent from "@testing-library/user-event";
import { UUID } from "crypto";
import { CompareMechanisms } from "../src/pages/CompareMechanisms";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";
import { AuthProvider } from "../src/components/AuthContext";
import { UserPreferencesProvider } from "../src/components/UserPreferencesContext";
import { Family, Reaction } from "../src/types/chemistryModels";
import * as getMethods from "../src/API/API_GetMethods";

// The page converts the API families. The test gives frontend families, so
// the conversion gives them back as they are.
vi.mock("../src/helpers/backendInteractions", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../src/helpers/backendInteractions")
  >()),
  apiToFrontendFamily: (family: unknown) => family,
}));

const id = (s: string) => s as UUID;

const reaction = (
  rid: string,
  reactants: string[],
  products: string[],
  rate: number,
  source?: string,
): Reaction => ({
  id: id(rid),
  name: "",
  description: null,
  type: "ARRHENIUS",
  reactants: reactants.map((s) => ({ speciesId: id(s), coefficient: 1 })),
  products: products.map((s) => ({ speciesId: id(s), coefficient: 1 })),
  attributes: { A: { value: rate } },
  sourceObjectId: source ? id(source) : null,
});

const live: Family = {
  id: id("fam"),
  name: "Ozone family",
  description: "",
  species: ["O3", "NO", "NO2", "O"].map((name) => ({
    id: id(name.toLowerCase()),
    name,
    description: null,
  })),
  phases: [],
  reactions: [
    reaction("r1", ["o3", "no"], ["no2"], 1),
    reaction("r2", ["no2"], ["no", "o"], 2),
  ],
  mechanisms: [
    {
      id: id("full"),
      name: "Full",
      description: null,
      familyId: id("fam"),
      reactionIds: [id("r1"), id("r2")],
      speciesIds: [],
      phaseIds: [],
    },
    {
      id: id("small"),
      name: "Small",
      description: null,
      familyId: id("fam"),
      reactionIds: [id("r1")],
      speciesIds: [],
      phaseIds: [],
    },
  ],
  verifiedVersions: [
    {
      id: id("v1"),
      familyId: id("fam"),
      familyVersionId: id("fv1"),
      sourceMechanismId: id("full"),
      mechanismId: id("frozen"),
      name: "Full-2020",
      verifiedDate: "2020-01-01T00:00:00Z",
      verifierId: id("u"),
      verifierUsername: "verifier",
      isDeprecated: false,
      isArchived: false,
    },
  ],
};

// The frozen family of the verified version. r2 had the rate 3 then.
const frozen: Family = {
  ...live,
  species: live.species.map((s) => ({
    ...s,
    id: id(`f${s.id}`),
    sourceObjectId: s.id,
  })),
  reactions: [
    reaction("fr1", ["fo3", "fno"], ["fno2"], 1, "r1"),
    reaction("fr2", ["fno2"], ["fno", "fo"], 3, "r2"),
  ],
  mechanisms: [
    {
      ...live.mechanisms[0],
      id: id("frozen"),
      reactionIds: [id("fr1"), id("fr2")],
    },
  ],
};

// Shows the query of the URL, so that the test can read it.
const Query = () => <div data-testid="query">{useLocation().search}</div>;

const renderPage = (query: string) =>
  render(
    <AuthProvider>
      <CustomThemeProvider>
        <UserPreferencesProvider>
          <MemoryRouter initialEntries={[`/compare?${query}`]}>
            <Routes>
              <Route
                path="/compare"
                element={
                  <>
                    <CompareMechanisms />
                    <Query />
                  </>
                }
              />
            </Routes>
          </MemoryRouter>
        </UserPreferencesProvider>
      </CustomThemeProvider>
    </AuthProvider>,
  );

describe("CompareMechanisms page", () => {
  beforeEach(() => {
    // No user is logged in.
    vi.spyOn(axios, "get").mockRejectedValue(new Error("401"));
    vi.spyOn(getMethods, "getFamily").mockResolvedValue(live as never);
    vi.spyOn(getMethods, "getFamilyVersion").mockResolvedValue(frozen as never);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("compares two live mechanisms and hides the same items by default", async () => {
    renderPage("family=fam&a=full&b=small");
    expect(await screen.findByText("NO2 -> NO + O")).toBeTruthy();
    expect(screen.getByText("Only in A")).toBeTruthy();
    expect(screen.queryByText("O3 + NO -> NO2")).toBeNull();

    fireEvent.click(screen.getByTestId("show-same"));
    expect(await screen.findByText("O3 + NO -> NO2")).toBeTruthy();
  });

  it("compares a verified version with its live mechanism", async () => {
    renderPage("family=fam&a=frozen&aVersion=fv1&b=full");
    expect(await screen.findByText("NO2 -> NO + O")).toBeTruthy();
    expect(getMethods.getFamilyVersion).toHaveBeenCalledWith("fam", "fv1");
    expect(screen.getByText("Changed")).toBeTruthy();
    expect(screen.getByText(/3 s-1 →/)).toBeTruthy();
  });

  it("swaps A and B in the URL", async () => {
    renderPage("family=fam&a=full&b=small");
    await screen.findByText("NO2 -> NO + O");
    fireEvent.click(screen.getByLabelText("Swap A and B"));
    await waitFor(() =>
      expect(screen.getByTestId("query").textContent).toBe(
        "?family=fam&a=small&b=full",
      ),
    );
    expect(await screen.findByText("Only in B")).toBeTruthy();
  });

  it("lists the mechanisms in alphabetical order, and finds one by its typed name", async () => {
    renderPage("family=fam&b=full");
    const input = await screen.findByRole("combobox", { name: "Mechanism A" });
    fireEvent.mouseDown(input);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Full (live)",
      "Full-2020 (verified 2020-01-01)",
      "Small (live)",
    ]);

    await userEvent.type(input, "sma");
    await waitFor(() =>
      expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
        "Small (live)",
      ]),
    );
    fireEvent.click(screen.getByRole("option", { name: "Small (live)" }));
    await waitFor(() =>
      expect(screen.getByTestId("query").textContent).toBe(
        "?family=fam&b=full&a=small",
      ),
    );
  });

  it("reads a browser draft from the browser", async () => {
    localStorage.setItem(
      "localFamilies",
      JSON.stringify([{ ...live, id: "draft" }]),
    );
    renderPage("family=draft&a=full&b=small");
    expect(await screen.findByText("NO2 -> NO + O")).toBeTruthy();
    expect(getMethods.getFamily).not.toHaveBeenCalled();
  });

  it("says when the family does not load", async () => {
    vi.mocked(getMethods.getFamily).mockRejectedValue(new Error("404"));
    renderPage("family=fam&a=full&b=small");
    expect(
      await screen.findByText(
        "You cannot see this family, or it does not exist.",
      ),
    ).toBeTruthy();
  });
});
