import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { ImportExportMenu } from "../src/components/familyEditor/ImportExportMenu";
import { Family, Mechanism } from "../src/types/chemistryModels";

const mechanism = (id: string, name: string): Mechanism => ({
  id: id as Mechanism["id"],
  name,
  description: null,
  familyId: "family-id" as Mechanism["familyId"],
  speciesIds: [],
  reactionIds: [],
  phaseIds: [],
});

const family = {
  id: "family-id",
  name: "Family",
  description: "",
  owner: null,
  isPublic: false,
  mechanisms: [mechanism("m1", "Mozart Full"), mechanism("m2", "Mozart Lite")],
  species: [],
  reactions: [],
  phases: [],
} as unknown as Family;

const radio = (formatId: string) =>
  screen.getByTestId(`export-format-${formatId}`);

describe("ImportExportMenu", () => {
  afterEach(cleanup);

  it("opens the export dialog with the current mechanism selected", async () => {
    render(
      <ImportExportMenu
        family={family}
        currentMechanism={family.mechanisms[1]}
      />,
    );
    fireEvent.click(screen.getByTestId("import-export-button"));
    fireEvent.click(screen.getByTestId("menu-export-mechanism"));

    expect(screen.getByTestId("export-dialog")).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Mechanism" }),
    ).toHaveTextContent("Mozart Lite");
    expect(radio("json")).toBeChecked();
  });

  it("opens the export dialog with MusicBox selected", async () => {
    render(<ImportExportMenu family={family} onImportNewFamily={vi.fn()} />);
    fireEvent.click(screen.getByTestId("import-export-button"));
    fireEvent.click(screen.getByTestId("menu-open-in-musicbox"));

    expect(
      screen.getByRole("combobox", { name: "Mechanism" }),
    ).toHaveTextContent("Mozart Full");
    expect(radio("musicbox")).toBeChecked();
    await waitFor(() =>
      expect(screen.getByTestId("export-open-in-musicbox")).toBeEnabled(),
    );
  });

  it("opens the export dialog with LaTeX selected", () => {
    render(<ImportExportMenu family={family} onImportNewFamily={vi.fn()} />);
    fireEvent.click(screen.getByTestId("import-export-button"));
    fireEvent.click(screen.getByTestId("menu-export-latex"));
    expect(radio("latex")).toBeChecked();
  });

  it("disables the export items when the family has no mechanisms", () => {
    render(
      <ImportExportMenu
        family={{ ...family, mechanisms: [] }}
        onImportNewFamily={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("import-export-button"));

    expect(screen.getByTestId("menu-export-mechanism")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("opens the import dialog with this family selected", () => {
    render(
      <ImportExportMenu
        family={family}
        onImportIntoFamily={vi.fn()}
        onImportNewFamily={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("import-export-button"));
    expect(screen.getByText("Import into Family")).toBeTruthy();
    fireEvent.click(screen.getByTestId("menu-import-mechanism"));

    expect(screen.getByTestId("import-dialog")).toBeTruthy();
    expect(
      within(screen.getByTestId("import-target-family")).getByRole("radio"),
    ).toBeChecked();
  });

  it("offers only a new family when the user cannot edit the family", () => {
    render(<ImportExportMenu family={family} onImportNewFamily={vi.fn()} />);
    fireEvent.click(screen.getByTestId("import-export-button"));
    fireEvent.click(screen.getByTestId("menu-import-mechanism"));

    expect(
      within(screen.getByTestId("import-target-new")).getByRole("radio"),
    ).toBeChecked();
    expect(
      within(screen.getByTestId("import-target-family")).getByRole("radio"),
    ).toBeDisabled();
  });
});
