import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  ExportMechanismButton,
  familyMechanismChoices,
  summaryMechanismChoices,
  verifiedVersionChoice,
} from "../src/components/ExportMechanismButton";
import {
  Family,
  FamilySummary,
  Mechanism,
  VerifiedMechanismVersion,
} from "../src/types/chemistryModels";
import * as API_GetMethods from "../src/API/API_GetMethods";
import * as backendInteractions from "../src/helpers/backendInteractions";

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

describe("familyMechanismChoices with verified versions", () => {
  it("lists the verified versions after the mechanisms", () => {
    const choices = familyMechanismChoices({
      ...family,
      verifiedVersions: [
        {
          id: "version-id",
          name: "Mozart Full v3",
        } as unknown as VerifiedMechanismVersion,
      ],
    });

    expect(choices.map((c) => c.label)).toEqual([
      "Mozart Full",
      "Mozart Lite",
      "Mozart Full v3 (verified)",
    ]);
    expect(choices[2].validate).toBe(false);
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

describe("verifiedVersionChoice", () => {
  afterEach(() => vi.restoreAllMocks());

  const version = {
    id: "version-id",
    familyId: "family-id",
    familyVersionId: "family-version-id",
    mechanismId: "m2",
    name: "Mozart Lite v1",
    notes: "",
    verifiedDate: "2026-08-01",
    verifierId: "user-id",
    verifierUsername: "b.okafor",
    isDeprecated: true,
    deprecationReason: "Superseded",
    deprecatedDate: "2026-09-01",
    deprecatedByUsername: "a.admin",
    isArchived: false,
  } as unknown as VerifiedMechanismVersion;

  it("loads the snapshot and gives the verification data, without a check", async () => {
    const getFamilyVersion = vi
      .spyOn(API_GetMethods, "getFamilyVersion")
      .mockResolvedValue({} as never);
    vi.spyOn(backendInteractions, "apiToFrontendFamily").mockReturnValue(
      family,
    );

    const choice = verifiedVersionChoice(family.id, version);
    expect(choice.label).toBe("Mozart Lite v1 (verified)");
    expect(choice.fileName).toBe("Mozart_Lite_v1");
    expect(choice.validate).toBe(false);

    const target = await choice.load();
    expect(getFamilyVersion).toHaveBeenCalledWith(
      "family-id",
      "family-version-id",
    );
    expect(target.mechanism.name).toBe("Mozart Lite");
    expect(target.metadata).toEqual({
      verifier: "b.okafor",
      verifiedDate: "2026-08-01",
      versionName: "Mozart Lite v1",
      notes: undefined,
      deprecation: {
        reason: "Superseded",
        deprecatedDate: "2026-09-01",
        deprecatedBy: "a.admin",
      },
    });
  });

  it("throws when the snapshot has no mechanism", async () => {
    vi.spyOn(API_GetMethods, "getFamilyVersion").mockResolvedValue({} as never);
    vi.spyOn(backendInteractions, "apiToFrontendFamily").mockReturnValue({
      ...family,
      mechanisms: [],
    });

    await expect(
      verifiedVersionChoice(family.id, version).load(),
    ).rejects.toThrow("The verified version has no mechanism.");
  });
});

describe("summaryMechanismChoices", () => {
  const summary = {
    ...family,
    mechanisms: family.mechanisms.map(({ id, name }) => ({ id, name })),
  } as unknown as FamilySummary;

  it("loads the full family one time for all the choices", async () => {
    const loadFamily = vi.fn(async () => family);
    const choices = summaryMechanismChoices(summary, loadFamily);
    expect(loadFamily).not.toHaveBeenCalled();

    expect((await choices[1].load()).mechanism.name).toBe("Mozart Lite");
    expect((await choices[0].load()).mechanism.name).toBe("Mozart Full");
    expect(loadFamily).toHaveBeenCalledTimes(1);
  });

  it("loads again after a failure", async () => {
    const loadFamily = vi
      .fn()
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(family);
    const choices = summaryMechanismChoices(summary, loadFamily);

    await expect(choices[0].load()).rejects.toThrow("Offline");
    expect((await choices[0].load()).mechanism.name).toBe("Mozart Full");
  });

  it("throws when the mechanism is not in the family", async () => {
    const choices = summaryMechanismChoices(summary, async () => ({
      ...family,
      mechanisms: [],
    }));
    await expect(choices[0].load()).rejects.toThrow(
      "The mechanism is not in the family.",
    );
  });
});
