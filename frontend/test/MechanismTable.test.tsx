import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { UUID } from "crypto";
import {
  MechanismTable,
  verifiedVersionsText,
} from "../src/components/familyEditor/MechanismTable";
import { CustomThemeProvider } from "../src/components/CustomThemeContext";
import {
  Mechanism,
  VerifiedMechanismVersion,
} from "../src/types/chemistryModels";

const mechanism = (id: string, name: string): Mechanism => ({
  id: id as UUID,
  familyId: "fam-1" as UUID,
  name,
  description: "",
  speciesIds: [],
  reactionIds: [],
  phaseIds: [],
});

const version = (
  id: string,
  sourceMechanismId: string,
  verifiedDate: string,
  extra: Partial<VerifiedMechanismVersion> = {},
): VerifiedMechanismVersion => ({
  id: id as UUID,
  familyId: "fam-1" as UUID,
  familyVersionId: "fver-1" as UUID,
  sourceMechanismId: sourceMechanismId as UUID,
  mechanismId: `${id}-copy` as UUID,
  name: id,
  verifiedDate,
  verifierId: "verifier-1" as UUID,
  verifierUsername: "verifier",
  isDeprecated: false,
  isArchived: false,
  ...extra,
});

describe("verifiedVersionsText", () => {
  it("Gives None when there are no versions", () => {
    expect(verifiedVersionsText([])).toBe("None");
  });

  it("Gives the count and the newest date", () => {
    expect(
      verifiedVersionsText([
        version("v1", "m1", "2016-08-13T00:00:00Z"),
        version("v2", "m1", "2019-06-11T00:00:00Z"),
        version("v3", "m1", "2017-03-13T00:00:00Z"),
      ]),
    ).toBe("3 (newest 2019-06-11)");
  });
});

describe("MechanismTable", () => {
  it("Shows the verified versions of each mechanism, without archived versions", () => {
    render(
      <CustomThemeProvider>
        <MechanismTable
          mechanisms={[mechanism("m1", "TS1"), mechanism("m2", "New one")]}
          verifiedVersions={[
            version("v1", "m1", "2016-08-13T00:00:00Z"),
            version("v2", "m1", "2017-03-13T00:00:00Z", {
              isDeprecated: true,
            }),
            version("v3", "m1", "2020-01-01T00:00:00Z", { isArchived: true }),
          ]}
          problemsByMechanism={new Map()}
          onOpen={vi.fn()}
        />
      </CustomThemeProvider>,
    );

    expect(screen.getByText("Verified versions")).toBeTruthy();
    expect(screen.getByText("2 (newest 2017-03-13)")).toBeTruthy();
    expect(screen.getByText("None")).toBeTruthy();
    expect(screen.queryByText("Not verified")).toBeNull();
  });
});
