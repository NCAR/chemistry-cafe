import { afterEach, describe, expect, it } from "vitest";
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
  within(screen.getByTestId(`export-format-${formatId}`)).getByRole("radio");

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
    render(<ImportExportMenu family={family} />);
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

  it("disables the export items when the family has no mechanisms", () => {
    render(<ImportExportMenu family={{ ...family, mechanisms: [] }} />);
    fireEvent.click(screen.getByTestId("import-export-button"));

    expect(screen.getByTestId("menu-export-mechanism")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});
