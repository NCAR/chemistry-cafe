import {
  Box,
  Button,
  ButtonGroup,
  Link,
  Popover,
  Tooltip,
  Typography,
} from "@mui/material";
import { useState, MouseEvent } from "react";
import { UUID } from "crypto";
import DownloadIcon from "@mui/icons-material/Download";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Family, Mechanism } from "../types/chemistryModels";
import {
  serializeMechanismJSON,
  serializeMechanismMusicBox as serializeMusicBoxConfiguration,
  serializeMechanismYAML,
} from "../helpers/serialization";
import {
  validateMechanism,
  ValidationIssue,
} from "../helpers/validationIssues";
import { ValidationErrorsModal } from "./modals/ValidationErrorsModal";
import {
  openMusicBoxWindow,
  sendFileToMusicBox,
} from "../helpers/musicBoxInteractive";

type RowActionsButtonProps =
  | {
      mechanism: Mechanism;
      family: Family;
    }
  | {
      /** The mechanism to download from the family that loadFamily gives */
      mechanismId: UUID;
      /** Loads the full family when the user opens the menu */
      loadFamily: () => Promise<Family>;
    };

/**
 * Displays the download options of a mechanism. The button can get the
 * family, or load it when the user opens the menu.
 */
export const DownloadMechanismButton: React.FC<RowActionsButtonProps> = (
  props,
) => {
  const [loadedFamily, setLoadedFamily] = useState<Family | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState<boolean>(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [validationErrors, setValidationErrors] = useState<ValidationIssue[]>(
    [],
  );
  const [pendingDownload, setPendingDownload] = useState<{
    createBlob: () => Blob | Promise<Blob>;
    variant: "JSON" | "YAML" | "MusicBox";
  } | null>(null);
  // The validation errors are for "Open in MusicBox Interactive".
  const [pendingOpen, setPendingOpen] = useState<boolean>(false);
  const [popupBlocked, setPopupBlocked] = useState<boolean>(false);

  // The mechanism and the family to download, or null until the family loads.
  const loadedMechanism =
    "loadFamily" in props
      ? loadedFamily?.mechanisms.find((m) => m.id === props.mechanismId)
      : undefined;
  const target =
    "family" in props
      ? { mechanism: props.mechanism, family: props.family }
      : loadedFamily && loadedMechanism
        ? { mechanism: loadedMechanism, family: loadedFamily }
        : null;

  const handleMenuOpen = (event: MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
    setOpen(true);
    if ("loadFamily" in props && !loadedFamily) {
      setLoadError(null);
      props
        .loadFamily()
        .then(setLoadedFamily)
        .catch((e: unknown) =>
          setLoadError(e instanceof Error ? e.message : String(e)),
        );
    }
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setOpen(false);
  };

  const downloadBlob = (blob: Blob, variant: "JSON" | "YAML" | "MusicBox") => {
    // Create invisible anchor tag

    const anchor = document.createElement("a");
    document.body.appendChild(anchor);

    // Setup blob rerefence
    let url = "";
    /* istanbul ignore if */
    if (window.URL.createObjectURL != undefined) {
      url = window.URL.createObjectURL(blob);
      anchor.href = url;
    }
    switch (variant) {
      case "JSON":
        anchor.download = "mechanism.json";
        break;
      case "YAML":
        anchor.download = "mechanism.yml";
        break;
      case "MusicBox":
        anchor.download = "musicbox.zip";
        break;
    }

    // Download the blob by simulating a click and cleanup anchor
    anchor.click();

    /* istanbul ignore if */
    if (window.URL.revokeObjectURL != undefined) {
      window.URL.revokeObjectURL(url);
    }
  };

  /**
   * Checks the mechanism, then downloads it. If the check fails, shows the
   * validator messages and does not download.
   */
  const validateAndDownload = async (
    createBlob: () => Blob | Promise<Blob>,
    variant: "JSON" | "YAML" | "MusicBox",
  ) => {
    if (!target) return;
    const errors = await validateMechanism(target.mechanism, target.family);
    if (errors.length > 0) {
      handleMenuClose();
      setPendingDownload({ createBlob, variant });
      setValidationErrors(errors);
      return;
    }
    downloadBlob(await createBlob(), variant);
  };

  const createMechanismFile = (mechanism: Mechanism, family: Family) => () =>
    new File([serializeMechanismJSON(mechanism, family)], "mechanism.json", {
      type: "application/json",
    });

  /**
   * Opens MusicBox Interactive in a new tab and sends the mechanism to it.
   * The tab opens before the validation, because the browser can block a
   * popup that opens after an `await`. If the validation fails, the tab
   * closes and the validator messages show.
   */
  const openInMusicBox = (validate: boolean) => {
    if (!target) return;
    const { mechanism, family } = target;
    const createFile = createMechanismFile(mechanism, family);
    const musicBox = openMusicBoxWindow();
    if (!musicBox) {
      setPopupBlocked(true);
      return;
    }
    setPopupBlocked(false);
    handleMenuClose();
    if (!validate) {
      sendFileToMusicBox(musicBox, createFile);
      return;
    }
    validateMechanism(mechanism, family).then((errors) => {
      if (errors.length > 0) {
        musicBox.close();
        setPendingOpen(true);
        setValidationErrors(errors);
        return;
      }
      sendFileToMusicBox(musicBox, createFile);
    });
  };

  const handleDownloadUnverified = () => {
    if (!target) return;
    handleMenuClose();
    downloadBlob(
      new Blob([serializeMechanismJSON(target.mechanism, target.family)], {
        type: "octet/stream",
      }),
      "JSON",
    );
  };

  // Shows the load state in the menu until the family loads.
  const loadMessage = loadError
    ? `The mechanism could not load: ${loadError}`
    : loadedFamily
      ? "The mechanism is not in the family."
      : "Loading the mechanism...";

  return (
    <>
      <Button
        aria-label="Download Mechanism Configuration"
        data-testid="download-mechanism"
        startIcon={<DownloadIcon />}
        sx={{ textTransform: "none" }}
        color="primary"
        onClick={handleMenuOpen}
      >
        Download
      </Button>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handleMenuClose}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "left",
        }}
      >
        {!target ? (
          <Typography
            variant="body2"
            color={loadError ? "error" : "text.secondary"}
            sx={{ p: 1.5 }}
          >
            {loadMessage}
          </Typography>
        ) : (
          <>
            <ButtonGroup variant="outlined">
              <Tooltip title="V1 configuration" arrow>
                <Button
                  aria-label="Download as a V1 JSON file"
                  data-testid="download-v1-json"
                  sx={{
                    textTransform: "none",
                  }}
                  onClick={() =>
                    validateAndDownload(
                      () =>
                        new Blob(
                          [
                            serializeMechanismJSON(
                              target.mechanism,
                              target.family,
                            ),
                          ],
                          { type: "octet/stream" },
                        ),
                      "JSON",
                    )
                  }
                >
                  JSON
                </Button>
              </Tooltip>
              <Tooltip title="V1 configuration" arrow>
                <Button
                  aria-label="Download as a V1 YAML file"
                  data-testid="download-v1-yaml"
                  sx={{
                    textTransform: "none",
                  }}
                  onClick={() =>
                    validateAndDownload(
                      () =>
                        new Blob(
                          [
                            serializeMechanismYAML(
                              target.mechanism,
                              target.family,
                            ),
                          ],
                          { type: "octet/stream" },
                        ),
                      "YAML",
                    )
                  }
                >
                  YAML
                </Button>
              </Tooltip>
              <Tooltip title="MusicBox configuration" arrow>
                <Button
                  aria-label="Download as a MusicBox configuration ZIP file"
                  data-testid="download-musicbox-zip"
                  sx={{
                    textTransform: "none",
                  }}
                  onClick={() =>
                    validateAndDownload(
                      () =>
                        serializeMusicBoxConfiguration(
                          target.mechanism,
                          target.family,
                        ),
                      "MusicBox",
                    )
                  }
                >
                  MusicBox
                </Button>
              </Tooltip>
              <Tooltip title="KPP export (coming soon)" arrow>
                <span>
                  <Button
                    aria-label="Download as a KPP file"
                    data-testid="download-kpp"
                    disabled
                    sx={{
                      textTransform: "none",
                    }}
                  >
                    KPP
                  </Button>
                </span>
              </Tooltip>
            </ButtonGroup>
            <Box sx={{ pt: 1, textAlign: "center" }}>
              <Button
                aria-label="Open in MusicBox Interactive"
                data-testid="open-in-musicbox"
                startIcon={<OpenInNewIcon />}
                sx={{ textTransform: "none" }}
                onClick={() => openInMusicBox(true)}
              >
                Open in MusicBox Interactive
              </Button>
              {popupBlocked && (
                <Typography variant="caption" color="error" display="block">
                  The browser blocked the new tab. Allow popups for this site.
                </Typography>
              )}
            </Box>
            <Box sx={{ pt: 1, pb: 0.5, textAlign: "center" }}>
              <Link
                component="button"
                variant="caption"
                color="text.secondary"
                onClick={handleDownloadUnverified}
                sx={{ cursor: "pointer", textDecoration: "underline" }}
              >
                Download current, unverified state
              </Link>
            </Box>
          </>
        )}
      </Popover>
      {target && (
        <ValidationErrorsModal
          open={validationErrors.length > 0}
          onClose={() => {
            setValidationErrors([]);
            setPendingDownload(null);
            setPendingOpen(false);
          }}
          message={
            pendingOpen
              ? `Fix these problems in "${target.mechanism.name}" before you open it in MusicBox Interactive.`
              : `Fix these problems in "${target.mechanism.name}" before you download it.`
          }
          anywayLabel={
            pendingOpen ? "Open current, unverified state" : undefined
          }
          family={target.family}
          errors={validationErrors}
          onDownloadAnyway={
            pendingOpen
              ? () => openInMusicBox(false)
              : pendingDownload
                ? async () => {
                    const blob = await pendingDownload.createBlob();
                    downloadBlob(blob, pendingDownload.variant);
                    setPendingDownload(null);
                  }
                : undefined
          }
        />
      )}
    </>
  );
};
