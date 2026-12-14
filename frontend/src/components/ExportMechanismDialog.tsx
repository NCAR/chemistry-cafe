import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import React, { useEffect, useRef, useState } from "react";
import { EXPORT_FORMATS, exportFileName } from "../exportFormats/registry";
import { EXPORT_FORMAT_GROUPS, ExportTarget } from "../exportFormats/types";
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

  /** Checks the mechanism, then downloads the file. */
  const handleDownload = async () => {
    if (!target) return;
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
      await download(target);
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
      download(target).catch((e: unknown) => setExportError(errorMessage(e)));
    }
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
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Select the mechanism, then the format.
          </Typography>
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

          <RadioGroup
            aria-label="Format"
            value={format.id}
            onChange={(e) => setFormatId(e.target.value)}
          >
            {EXPORT_FORMAT_GROUPS.map((group) => (
              <Box key={group} sx={{ mt: 2 }}>
                <Typography variant="overline" color="text.secondary">
                  {group}
                </Typography>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(160px, 1fr))",
                    gap: 1,
                  }}
                >
                  {EXPORT_FORMATS.filter((f) => f.group === group).map((f) => (
                    <FormControlLabel
                      key={f.id}
                      value={f.id}
                      data-testid={`export-format-${f.id}`}
                      control={<Radio size="small" />}
                      label={
                        <Box>
                          <Typography variant="body2" fontWeight={500}>
                            {f.label}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {f.description}
                          </Typography>
                        </Box>
                      }
                      sx={{
                        m: 0,
                        pr: 1,
                        border: 1,
                        borderRadius: 1,
                        borderColor:
                          f.id === format.id ? "primary.main" : "divider",
                      }}
                    />
                  ))}
                </Box>
              </Box>
            ))}
          </RadioGroup>

          {format.opensInMusicBox && (
            <Typography variant="body2" sx={{ mt: 2 }}>
              Download a MusicBox configuration with this mechanism as a v1
              MechConfig file, or open the mechanism in MusicBox Interactive in
              a new tab.
            </Typography>
          )}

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
            variant={format.opensInMusicBox ? "outlined" : "contained"}
            data-testid="export-download"
            disabled={!target || busy}
            onClick={handleDownload}
          >
            {format.opensInMusicBox ? "Download configuration" : "Download"}
          </Button>
          {format.opensInMusicBox && (
            <Button
              variant="contained"
              data-testid="export-open-in-musicbox"
              startIcon={<OpenInNewIcon />}
              disabled={!target || busy}
              onClick={() => openInMusicBox(choice?.validate !== false)}
            >
              Open in MusicBox Interactive
            </Button>
          )}
        </DialogActions>
      </Dialog>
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
