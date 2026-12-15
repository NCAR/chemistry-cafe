import { Button, ButtonProps } from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import React, { useState } from "react";
import {
  Family,
  FamilySummary,
  Mechanism,
  VerifiedMechanismVersion,
} from "../types/chemistryModels";
import { getFamilyVersion } from "../API/API_GetMethods";
import { apiToFrontendFamily } from "../helpers/backendInteractions";
import {
  ExportChoice,
  ExportMechanismDialog,
  toFileBaseName,
} from "./ExportMechanismDialog";

/**
 * Gives the export choice of a verified version. The choice loads the
 * snapshot of the family, and the file keeps the verification data.
 */
export const verifiedVersionChoice = (
  familyId: Family["id"],
  version: VerifiedMechanismVersion,
): ExportChoice => ({
  id: version.id,
  label: `${version.name} (verified)`,
  fileName: toFileBaseName(version.name),
  validate: false,
  load: async () => {
    const family = apiToFrontendFamily(
      await getFamilyVersion(familyId, version.familyVersionId),
    );
    const mechanism =
      family.mechanisms.find((m) => m.id === version.mechanismId) ??
      family.mechanisms[0];
    if (!mechanism) {
      throw new Error("The verified version has no mechanism.");
    }
    return {
      mechanism,
      family,
      metadata: {
        verifier: version.verifierName || version.verifierUsername,
        verifiedDate: version.verifiedDate,
        versionName: version.name,
        notes: version.notes || undefined,
        deprecation: version.isDeprecated
          ? {
              reason: version.deprecationReason,
              deprecatedDate: version.deprecatedDate,
              deprecatedBy: version.deprecatedByUsername,
            }
          : undefined,
      },
    };
  },
});

/**
 * Gives an export choice for each mechanism of the family, then for each
 * verified version. If `current` is given, its choice replaces the saved
 * mechanism with the same ID, so the export includes the changes that are
 * not applied.
 */
export const familyMechanismChoices = (
  family: Family,
  current?: Mechanism,
): ExportChoice[] => [
  ...family.mechanisms.map((saved) => {
    const mechanism = current && current.id === saved.id ? current : saved;
    return {
      id: mechanism.id,
      label: mechanism.name,
      fileName: toFileBaseName(mechanism.name),
      load: () => ({ mechanism, family }),
    };
  }),
  ...(family.verifiedVersions ?? []).map((version) =>
    verifiedVersionChoice(family.id, version),
  ),
];

/**
 * Gives an export choice for each mechanism of a family summary. The full
 * family loads only when the dialog loads a choice, and it loads one time
 * for all the choices.
 */
export const summaryMechanismChoices = (
  summary: FamilySummary,
  loadFamily: (summary: FamilySummary) => Promise<Family>,
): ExportChoice[] => {
  let loaded: Promise<Family> | null = null;
  const load = () => {
    loaded ??= loadFamily(summary).catch((e: unknown) => {
      // Lets the next choice try again.
      loaded = null;
      throw e;
    });
    return loaded;
  };
  return summary.mechanisms.map((m) => ({
    id: m.id,
    label: m.name,
    fileName: toFileBaseName(m.name),
    load: async () => {
      const family = await load();
      const mechanism = family.mechanisms.find((x) => x.id === m.id);
      if (!mechanism) {
        throw new Error("The mechanism is not in the family.");
      }
      return { mechanism, family };
    },
  }));
};

type ExportMechanismButtonProps = {
  choices: ExportChoice[];
  initialChoiceId?: string;
  size?: ButtonProps["size"];
};

/** A button that opens the export dialog. */
export const ExportMechanismButton: React.FC<ExportMechanismButtonProps> = ({
  choices,
  initialChoiceId,
  size,
}) => {
  const [open, setOpen] = useState<boolean>(false);
  return (
    <>
      <Button
        aria-label="Export mechanism"
        data-testid="export-mechanism"
        startIcon={<DownloadIcon />}
        sx={{ textTransform: "none" }}
        size={size}
        onClick={() => setOpen(true)}
      >
        Export…
      </Button>
      <ExportMechanismDialog
        open={open}
        onClose={() => setOpen(false)}
        choices={choices}
        initialChoiceId={initialChoiceId}
      />
    </>
  );
};
