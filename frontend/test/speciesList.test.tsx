import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UUID } from "crypto";
import { Family } from "../src/types/chemistryModels";
import {
  addSpeciesByName,
  splitSpeciesNames,
} from "../src/helpers/editorHelpers";
import { SpeciesView } from "../src/components/familyEditor/SpeciesView";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";

const family = {
  id: "fam-1" as UUID,
  name: "Test",
  description: "",
  isPublic: false,
  species: [
    {
      id: "00000000-0000-0000-0000-000000000001" as UUID,
      name: "O3",
      description: "",
    },
  ],
  phases: [],
  reactions: [],
  mechanisms: [],
} as unknown as Family;

describe("addSpeciesByName", () => {
  it("splits the names at spaces, commas, and line breaks", () => {
    expect(splitSpeciesNames(" O3 NO,NO2\nOH\r\n, ")).toEqual([
      "O3",
      "NO",
      "NO2",
      "OH",
    ]);
  });

  it("adds the new names and skips the names that are already there", () => {
    const result = addSpeciesByName(family, "NO O3 NO2 NO");
    expect(result.added).toEqual(["NO", "NO2"]);
    expect(result.skipped).toEqual(["O3"]);
    expect(result.family.species.map((s) => s.name).sort()).toEqual([
      "NO",
      "NO2",
      "O3",
    ]);
    const ids = new Set(result.family.species.map((s) => s.id));
    expect(ids.size).toBe(3);
  });
});

describe("The species list box", () => {
  afterEach(cleanup);

  it("opens from the import menu and adds the species", () => {
    const updateFamily = vi.fn();
    const onSuccess = vi.fn();
    render(
      <CustomThemeProvider>
        <SpeciesView
          family={family}
          updateFamily={updateFamily}
          onSuccess={onSuccess}
        />
      </CustomThemeProvider>,
    );

    fireEvent.click(screen.getByTestId("import-species-button"));
    expect(screen.getByTestId("import-species-button-csv")).toBeTruthy();
    fireEvent.click(screen.getByTestId("import-species-list"));

    const add = screen.getByTestId("species-list-add");
    expect(add).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Species names"), {
      target: { value: "O3 NO OH" },
    });
    expect(screen.getByText("3 names")).toBeTruthy();
    fireEvent.click(add);

    const updated = updateFamily.mock.calls[0][0] as Family;
    expect(updated.species.map((s) => s.name).sort()).toEqual([
      "NO",
      "O3",
      "OH",
    ]);
    expect(onSuccess).toHaveBeenCalledWith(
      "Added 2 species. Skipped 1 that is already in the family: O3.",
    );
  });

  it("has no list box when the family is read-only", () => {
    render(
      <CustomThemeProvider>
        <SpeciesView family={family} updateFamily={vi.fn()} readOnly />
      </CustomThemeProvider>,
    );
    expect(screen.queryByTestId("import-species-button")).toBeNull();
  });
});
