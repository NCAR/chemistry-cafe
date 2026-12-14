import { afterEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { UUID } from "crypto";
import { SpeciesTable } from "../src/components/familyEditor/SpeciesTable";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";
import { Species } from "../src/types/chemistryModels";
import { searchRank } from "../src/helpers/searchRank";

afterEach(() => {
  cleanup();
});

const makeSpecies = (name: string, description: string | null = null) =>
  ({ id: `species-${name}` as UUID, name, description }) as Species;

// In name order, the exact match "M" is in the middle of the matches.
const species = [
  makeSpecies("CH3O2", "methyl peroxy radical"),
  makeSpecies("HMML"),
  makeSpecies("M", "third body"),
  makeSpecies("MACR"),
  makeSpecies("O3"),
];

/** Gives the names of the rows in the order that the table shows them. */
const rowNames = () =>
  screen
    .getAllByRole("row")
    .slice(1) // The first row is the header.
    .map((row) => row.querySelector('[data-field="name"]')?.textContent);

const search = (text: string) =>
  fireEvent.change(screen.getByPlaceholderText("Search species"), {
    target: { value: text },
  });

describe("searchRank", () => {
  it("ranks an exact name, then a start, then a part, then no match", () => {
    expect(searchRank("M", ["m"])).toBe(0);
    expect(searchRank("MACR", ["m"])).toBe(1);
    expect(searchRank("HMML", ["m"])).toBe(2);
    expect(searchRank("CH3O2", ["m"])).toBe(3);
  });

  it("uses the best word of the search", () => {
    expect(searchRank("MACR", ["xyz", "macr"])).toBe(0);
    expect(searchRank("MACR", ["", "cr"])).toBe(2);
  });
});

describe("SpeciesTable search", () => {
  it("shows the best name matches first, and the name order after the search", async () => {
    render(
      <CustomThemeProvider>
        <SpeciesTable species={species} />
      </CustomThemeProvider>,
    );
    expect(rowNames()).toEqual(["CH3O2", "HMML", "M", "MACR", "O3"]);

    search("M");

    // CH3O2 matches only in its description, so it is last. O3 does not match.
    await waitFor(() => {
      expect(rowNames()).toEqual(["M", "MACR", "HMML", "CH3O2"]);
    });

    search("");

    await waitFor(() => {
      expect(rowNames()).toEqual(["CH3O2", "HMML", "M", "MACR", "O3"]);
    });
  });
  it("keeps the best name matches first in a descending name sort", async () => {
    render(
      <CustomThemeProvider>
        <SpeciesTable species={[...species, makeSpecies("MPAN")]} />
      </CustomThemeProvider>,
    );

    search("M");
    await waitFor(() => {
      expect(rowNames()).toEqual(["M", "MACR", "MPAN", "HMML", "CH3O2"]);
    });

    // The first click on the Name header gives a descending sort, because
    // the search already sorts by name in ascending order.
    fireEvent.click(screen.getByText("Name"));

    // MACR and MPAN have the same rank, so only they change places.
    await waitFor(() => {
      expect(rowNames()).toEqual(["M", "MPAN", "MACR", "HMML", "CH3O2"]);
    });
  });
});
