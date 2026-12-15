import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import React from "react";
import { ExportProblem } from "../../exportFormats/shared/problems";

type ExportProblemsDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The label of the format, for example "KPP". */
  formatLabel: string;
  mechanismName: string;
  problems: ExportProblem[];
  onDownloadAnyway: () => void;
};

const countText = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * Shows the items that a format cannot write before the download. The user
 * must accept the problems to download the file.
 */
export const ExportProblemsDialog: React.FC<ExportProblemsDialogProps> = ({
  open,
  onClose,
  formatLabel,
  mechanismName,
  problems,
  onDownloadAnyway,
}) => {
  const errors = problems.filter((p) => p.severity === "error").length;
  const warnings = problems.length - errors;
  const summary = [
    errors > 0 && `leaves out ${countText(errors, "item")}`,
    warnings > 0 && `has ${countText(warnings, "item")} to check`,
  ]
    .filter(Boolean)
    .join(" and ");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      data-testid="export-problems-dialog"
    >
      <DialogTitle>Problems in the {formatLabel} file</DialogTitle>
      <DialogContent>
        <Alert severity="warning" sx={{ mb: 2 }}>
          {`The ${formatLabel} file of "${mechanismName}" ${summary}. The report in the file lists them too.`}
        </Alert>
        <Box
          component="ul"
          sx={{ m: 0, pl: 2, maxHeight: 360, overflowY: "auto" }}
        >
          {problems.map((p, i) => (
            <Box component="li" key={`${p.item}-${i}`} sx={{ mb: 1 }}>
              <Typography
                variant="body2"
                sx={{ fontFamily: "monospace", wordBreak: "break-word" }}
              >
                {p.severity === "warning" ? "Check: " : "Left out: "}
                {p.item}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {p.message}
              </Typography>
            </Box>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          color="warning"
          data-testid="export-problems-download-anyway"
          onClick={onDownloadAnyway}
        >
          Download anyway
        </Button>
      </DialogActions>
    </Dialog>
  );
};
