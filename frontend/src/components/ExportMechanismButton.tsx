import { Button, ButtonProps } from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import React, { useState } from "react";
import { Family, Mechanism } from "../types/chemistryModels";
import {
  ExportChoice,
  ExportMechanismDialog,
  toFileBaseName,
} from "./ExportMechanismDialog";

/**
 * Gives an export choice for each mechanism of the family. If `current` is
 * given, its choice replaces the saved mechanism with the same ID, so the
 * export includes the changes that are not applied.
 */
export const familyMechanismChoices = (
  family: Family,
  current?: Mechanism,
): ExportChoice[] =>
  family.mechanisms.map((saved) => {
    const mechanism = current && current.id === saved.id ? current : saved;
    return {
      id: mechanism.id,
      label: mechanism.name,
      fileName: toFileBaseName(mechanism.name),
      load: () => ({ mechanism, family }),
    };
  });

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
