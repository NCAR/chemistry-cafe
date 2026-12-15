import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import React, { useEffect, useRef, useState } from "react";
import { EXPORT_FORMATS, exportFileName } from "../exportFormats/registry";
import {
  EXPORT_FORMAT_GROUPS,
  ExportFormat,
  ExportFormatGroup,
  ExportTarget,
} from "../exportFormats/types";
import { downloadBlob } from "../exportFormats/shared/files";
import { serializeMechanismJSON } from "../helpers/serialization";
import {
  validateMechanism,
  ValidationIssue,
} from "../helpers/validationIssues";
import {
  openMusicBoxWindow,
  sendFileToMusicBox,
} from "../helpers/musicBoxInteractive";
import { ValidationErrorsModal } from "./modals/ValidationErrorsModal";
import { ExportProblemsDialog } from "./modals/ExportProblemsDialog";
import { ExportProblem } from "../exportFormats/shared/problems";

export type { ExportTarget };

/** One item of the mechanism select of the dialog. */
export type ExportChoice = {
  /** A key that is unique in the choices. */
  id: string;
  label: string;
  /** The file name, without the extension. */
  fileName: string;
  /**
   * If false, the dialog does not check the mechanism. A verified version
   * had its check when it was verified.
   */
  validate?: boolean;
  /** Gives the mechanism. The dialog calls it when the user selects the choice. */
  load: () => ExportTarget | Promise<ExportTarget>;
};

type ExportMechanismDialogProps = {
  open: boolean;
  onClose: () => void;
  choices: ExportChoice[];
  /** The choice that is selected when the dialog opens. The default is the first. */
  initialChoiceId?: string;
  /** The format that is selected when the dialog opens. The default is the first. */
  initialFormatId?: string;
};

type LoadState =
  | { status: "loading" }
  | { status: "ready"; target: ExportTarget }
  | { status: "error"; message: string };

const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : String(e);

/** Makes a file name from a mechanism name. */
export const toFileBaseName = (name: string) =>
  name.trim().replace(/[^A-Za-z0-9._-]+/g, "_") || "mechanism";

/** The chips of a group. Formats with the same label share one chip. */
const chipsOf = (group: ExportFormatGroup) => {
  const chips = new Map<string, ExportFormat[]>();
  EXPORT_FORMATS.filter((f) => f.group === group).forEach((f) =>
    chips.set(f.label, [...(chips.get(f.label) ?? []), f]),
  );
  return [...chips.values()];
};

/**
 * The dialog that exports one mechanism. The user selects the mechanism,
 * then the format. The dialog checks the mechanism before the download, and
 * shows the problems that the check finds.
 */
export const ExportMechanismDialog: React.FC<ExportMechanismDialogProps> = ({
  open,
  onClose,
  choices,
  initialChoiceId,
  initialFormatId,
}) => {
  const [choiceId, setChoiceId] = useState<string>("");
  const [formatId, setFormatId] = useState<string>(EXPORT_FORMATS[0].id);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [busy, setBusy] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [popupBlocked, setPopupBlocked] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<ValidationIssue[]>(
    [],
  );
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  // The items that the format cannot write. The user must accept them to
  // download the file.
  const [problems, setProblems] = useState<ExportProblem[]>([]);
  const [pendingAction, setPendingAction] = useState<
    "download" | "open" | null
  >(null);

  // The parent can make a new array on each render, so the load effect reads
  // the choices from a ref.
  const choicesRef = useRef(choices);
  choicesRef.current = choices;

  // Selects the initial choice and format each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setChoiceId(initialChoiceId ?? choicesRef.current[0]?.id ?? "");
    setFormatId(initialFormatId ?? EXPORT_FORMATS[0].id);
    setExportError(null);
    setPopupBlocked(false);
    setValidationErrors([]);
    setPendingAction(null);
    setPreviewOpen(false);
    setProblems([]);
  }, [open, initialChoiceId, initialFormatId]);

  // Loads the selected choice.
  useEffect(() => {
    if (!open || !choiceId) return;
    const choice = choicesRef.current.find((c) => c.id === choiceId);
    if (!choice) {
      setLoad({ status: "error", message: "The mechanism is not available." });
      return;
    }
    let current = true;
    setLoad({ status: "loading" });
    Promise.resolve()
      .then(choice.load)
      .then(
        (target) => current && setLoad({ status: "ready", target }),
        (e: unknown) =>
          current && setLoad({ status: "error", message: errorMessage(e) }),
      );
    return () => {
      current = false;
    };
  }, [open, choiceId]);

  const choice = choices.find((c) => c.id === choiceId);
  const format =
    EXPORT_FORMATS.find((f) => f.id === formatId) ?? EXPORT_FORMATS[0];
  const target = load.status === "ready" ? load.target : null;
  const checks = format.validate && choice?.validate !== false;

  const download = async (exportTarget: ExportTarget) => {
    if (!choice) return;
    const blob = await format.write(exportTarget, choice.fileName);
    downloadBlob(blob, exportFileName(choice.fileName, format));
    onClose();
  };

  /**
   * Downloads the file. If the format cannot write some items, the problems
   * show first, and the user must accept them.
   */
  const checkThenDownload = async (exportTarget: ExportTarget) => {
    const found = format.check?.(exportTarget) ?? [];
    if (found.length > 0) {
      setProblems(found);
      return;
    }
    await download(exportTarget);
  };

  /** Checks the mechanism, then downloads the file. */
  const handleDownload = async () => {
    if (!target) return;
    if (format.Preview) {
      setPreviewOpen(true);
      return;
    }
    setBusy(true);
    setExportError(null);
    try {
      if (checks) {
        const errors = await validateMechanism(target.mechanism, target.family);
        if (errors.length > 0) {
          setPendingAction("download");
          setValidationErrors(errors);
          return;
        }
      }
      await checkThenDownload(target);
    } catch (e) {
      setExportError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Opens MusicBox Interactive in a new tab and sends the mechanism to it.
   * The tab opens before the check, because the browser can block a popup
   * that opens after an `await`. If the check fails, the tab closes and the
   * problems show.
   */
  const openInMusicBox = (validate: boolean) => {
    if (!target) return;
    const { mechanism, family } = target;
    const createFile = () =>
      new File([serializeMechanismJSON(mechanism, family)], "mechanism.json", {
        type: "application/json",
      });
    const musicBox = openMusicBoxWindow();
    if (!musicBox) {
      setPopupBlocked(true);
      return;
    }
    setPopupBlocked(false);
    if (!validate) {
      sendFileToMusicBox(musicBox, createFile);
      onClose();
      return;
    }
    setBusy(true);
    validateMechanism(mechanism, family)
      .then((errors) => {
        if (errors.length > 0) {
          musicBox.close();
          setPendingAction("open");
          setValidationErrors(errors);
          return;
        }
        sendFileToMusicBox(musicBox, createFile);
        onClose();
      })
      .catch((e: unknown) => {
        musicBox.close();
        setExportError(errorMessage(e));
      })
      .finally(() => setBusy(false));
  };

  const closeValidationErrors = () => {
    setValidationErrors([]);
    setPendingAction(null);
  };

  const handleAnyway = () => {
    if (!target) return;
    const action = pendingAction;
    closeValidationErrors();
    if (action === "open") {
      openInMusicBox(false);
    } else {
      checkThenDownload(target).catch((e: unknown) =>
        setExportError(errorMessage(e)),
      );
    }
  };

  const downloadAnyway = () => {
    if (!target) return;
    setProblems([]);
    download(target).catch((e: unknown) => setExportError(errorMessage(e)));
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        fullWidth
        maxWidth="sm"
        data-testid="export-dialog"
      >
        <DialogTitle>Export a mechanism</DialogTitle>
        <DialogContent>
          <TextField
            select
            fullWidth
            size="small"
            label="Mechanism"
            value={choice ? choiceId : ""}
            onChange={(e) => setChoiceId(e.target.value)}
            disabled={choices.length < 2}
            slotProps={{ htmlInput: { "data-testid": "export-mechanism" } }}
          >
            {choices.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.label}
              </MenuItem>
            ))}
          </TextField>

          {/* MUSICA comes first. The button that opens the mechanism in
              MusicBox Interactive is always visible. */}
          <Box role="radiogroup" aria-label="Format">
            {EXPORT_FORMAT_GROUPS.map((group) => {
              const chips = chipsOf(group);
              if (chips.length === 0) return null;
              return (
                <Box key={group} sx={{ mt: 2 }}>
                  <Typography
                    variant="overline"
                    color="text.secondary"
                    component="div"
                    sx={{ lineHeight: 2 }}
                  >
                    {group}
                  </Typography>
                  {group === "MUSICA" && (
                    <Button
                      variant="contained"
                      data-testid="export-open-in-musicbox"
                      startIcon={<OpenInNewIcon />}
                      disabled={!target || busy}
                      onClick={() => openInMusicBox(choice?.validate !== false)}
                      sx={{ mb: 1.5 }}
                    >
                      Open in MusicBox Interactive
                    </Button>
                  )}
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 1,
                    }}
                  >
                    {chips.map((formats) => {
                      const selected = formats.includes(format);
                      return (
                        <Chip
                          key={formats[0].id}
                          label={formats[0].label}
                          role="radio"
                          aria-checked={selected}
                          data-testid={`export-format-${formats[0].id}`}
                          color={selected ? "primary" : "default"}
                          variant={selected ? "filled" : "outlined"}
                          onClick={() =>
                            !selected && setFormatId(formats[0].id)
                          }
                        />
                      );
                    })}
                    {chips
                      .filter((formats) => formats.length > 1)
                      .filter((formats) => formats.includes(format))
                      .map((formats) => (
                        <ToggleButtonGroup
                          key="file-type"
                          exclusive
                          size="small"
                          aria-label="File type"
                          value={format.id}
                          onChange={(_, id: string | null) =>
                            id && setFormatId(id)
                          }
                        >
                          {formats.map((f) => (
                            <ToggleButton
                              key={f.id}
                              value={f.id}
                              data-testid={`export-file-type-${f.id}`}
                              sx={{ py: 0.25, px: 1, fontSize: "0.75rem" }}
                            >
                              {f.fileType ?? f.extension}
                            </ToggleButton>
                          ))}
                        </ToggleButtonGroup>
                      ))}
                  </Box>
                </Box>
              );
            })}
          </Box>

          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 2 }}
            data-testid="export-format-description"
          >
            {format.description}
          </Typography>

          {load.status === "loading" && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 2 }}>
              <CircularProgress size={16} />
              <Typography variant="body2" color="text.secondary">
                Loading the mechanism...
              </Typography>
            </Box>
          )}
          {load.status === "error" && (
            <Alert severity="error" sx={{ mt: 2 }}>
              The mechanism could not load: {load.message}
            </Alert>
          )}
          {exportError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              The export failed: {exportError}
            </Alert>
          )}
          {popupBlocked && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              The browser blocked the new tab. Allow popups for this site.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          {checks && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ mr: "auto", pl: 2 }}
            >
              Checks the mechanism first.
            </Typography>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="outlined"
            data-testid="export-download"
            disabled={!target || busy}
            onClick={handleDownload}
          >
            {format.Preview ? "Preview…" : "Download"}
          </Button>
        </DialogActions>
      </Dialog>
      {target && choice && format.Preview && (
        <format.Preview
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          onDownloaded={() => {
            setPreviewOpen(false);
            onClose();
          }}
          target={target}
          fileName={choice.fileName}
        />
      )}
      {target && (
        <ExportProblemsDialog
          open={problems.length > 0}
          onClose={() => setProblems([])}
          formatLabel={format.label}
          mechanismName={target.mechanism.name}
          problems={problems}
          onDownloadAnyway={downloadAnyway}
        />
      )}
      {target && (
        <ValidationErrorsModal
          open={validationErrors.length > 0}
          onClose={closeValidationErrors}
          message={
            pendingAction === "open"
              ? `Fix these problems in "${target.mechanism.name}" before you open it in MusicBox Interactive.`
              : `Fix these problems in "${target.mechanism.name}" before you download it.`
          }
          anywayLabel={
            pendingAction === "open"
              ? "Open current, unverified state"
              : undefined
          }
          family={target.family}
          errors={validationErrors}
          onDownloadAnyway={handleAnyway}
        />
      )}
    </>
  );
};
