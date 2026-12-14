import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UUID } from "crypto";
import { OtherPropertiesModal } from "../src/components/modals/OtherPropertiesModal";
import { SpeciesTable } from "../src/components/familyEditor/SpeciesTable";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";
import { Species } from "../src/types/chemistryModels";

afterEach(() => {
  cleanup();
});

/** Opens an editable modal, adds one row with this key, and saves. */
const saveNewKey = (key: string, properties = {}) => {
  const onSubmit = vi.fn();
  render(
    <OtherPropertiesModal
      open
      properties={properties}
      onClose={() => {}}
      onSubmit={onSubmit}
    />,
  );
  fireEvent.click(screen.getByLabelText("Add Other Property"));
  const keys = screen.getAllByLabelText("Key");
  fireEvent.change(keys[keys.length - 1], { target: { value: key } });
  fireEvent.click(screen.getByText("Save Changes"));
  return onSubmit;
};

describe("OtherPropertiesModal keys", () => {
  it("removes a __ that the user types in front of a key", () => {
    const onSubmit = saveNewKey("__cam_chem");

    expect(onSubmit).toHaveBeenCalledWith({ cam_chem: "" });
  });

  it("finds a key that is used twice when only one has the __", () => {
    const onSubmit = saveNewKey("__scale", { scale: 1 });

    expect(onSubmit).not.toHaveBeenCalled();
    // Both rows with the key show the error.
    expect(screen.getAllByText("Key is used twice")).toHaveLength(2);
  });
});

const species: Array<Species> = [
  {
    id: "species-o3" as UUID,
    name: "O3",
    description: null,
    otherProperties: { scale: 2 },
  },
  { id: "species-o2" as UUID, name: "O2", description: null },
];

const renderTable = (onRowUpdate?: (species: Species) => void) =>
  render(
    <CustomThemeProvider>
      <SpeciesTable species={species} onRowUpdate={onRowUpdate} />
    </CustomThemeProvider>,
  );

/** Double-clicks the Other Properties cell of the row with this text. */
const openCell = (text: string) =>
  fireEvent.doubleClick(screen.getByText(text).closest('[role="gridcell"]')!);

describe("Other Properties column", () => {
  it("edits the properties of a row from its cell", () => {
    const onRowUpdate = vi.fn();
    renderTable(onRowUpdate);

    openCell("__scale = 2");
    // The species modal opens on its first model tab.
    fireEvent.click(screen.getByRole("tab", { name: "Key/Value" }));
    fireEvent.change(screen.getByDisplayValue("2"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByText("Save Changes"));

    expect(onRowUpdate).toHaveBeenCalledWith({
      ...species[0],
      otherProperties: { scale: 3 },
    });
  });

  it("only shows the properties of a read-only table", () => {
    renderTable();

    openCell("__scale = 2");

    expect(screen.queryByText("Save Changes")).toBeNull();
    expect(screen.getByText("Close")).toBeTruthy();
  });
});
