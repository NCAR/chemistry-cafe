import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  ExportMechanismButton,
  familyMechanismChoices,
} from "../src/components/ExportMechanismButton";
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

describe("familyMechanismChoices", () => {
  it("gives a choice for each mechanism, with the changes of the current one", async () => {
    const edited = { ...family.mechanisms[1], name: "Mozart Lite 2" };
    const choices = familyMechanismChoices(family, edited);

    expect(choices.map((c) => c.label)).toEqual([
      "Mozart Full",
      "Mozart Lite 2",
    ]);
    expect(choices[1].fileName).toBe("Mozart_Lite_2");
    expect((await choices[1].load()).mechanism).toBe(edited);
    expect((await choices[0].load()).family).toBe(family);
  });
});

describe("ExportMechanismButton", () => {
  afterEach(cleanup);

  it("opens the dialog with the initial mechanism selected", () => {
    render(
      <ExportMechanismButton
        choices={familyMechanismChoices(family)}
        initialChoiceId="m2"
      />,
    );
    expect(screen.queryByTestId("export-dialog")).toBeNull();

    fireEvent.click(screen.getByTestId("export-mechanism"));
    expect(screen.getByTestId("export-dialog")).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Mechanism" }),
    ).toHaveTextContent("Mozart Lite");
  });
});
