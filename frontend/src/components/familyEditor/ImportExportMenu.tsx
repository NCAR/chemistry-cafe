import {
  Button,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
} from "@mui/material";
import ImportExportIcon from "@mui/icons-material/ImportExport";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import DownloadIcon from "@mui/icons-material/Download";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import ArticleIcon from "@mui/icons-material/Article";
import React, { useState } from "react";
import { Family, Mechanism } from "../../types/chemistryModels";
import { ExportMechanismDialog } from "../ExportMechanismDialog";
import { familyMechanismChoices } from "../ExportMechanismButton";
import { ImportMechanismDialog } from "../ImportMechanismDialog";
import { ImportConflictMode } from "../../helpers/mechanismImport";

type ImportExportMenuProps = {
  family: Family;
  /** The mechanism that the editor shows, if any. The dialog selects it. */
  currentMechanism?: Mechanism | null;
  /**
   * Adds an imported mechanism to this family. Without it, the user can
   * import only into a new family.
   */
  onImportIntoFamily?: (imported: Family, mode: ImportConflictMode) => void;
  /** Opens a new family that the import made. */
  onImportNewFamily: (family: Family) => void;
};

/**
 * The Import / Export button of the family editor. Each export item opens the
 * export dialog with the current mechanism selected. The import item opens
 * the import dialog with this family selected.
 */
export const ImportExportMenu: React.FC<ImportExportMenuProps> = ({
  family,
  currentMechanism,
  onImportIntoFamily,
  onImportNewFamily,
}) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  // The format that the export dialog opens with, or null when it is closed.
  const [exportFormatId, setExportFormatId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState<boolean>(false);

  const openExport = (formatId: string) => {
    setAnchorEl(null);
    setExportFormatId(formatId);
  };

  const hasMechanisms = family.mechanisms.length > 0;

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        startIcon={<ImportExportIcon />}
        endIcon={<ArrowDropDownIcon />}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        data-testid="import-export-button"
        aria-haspopup="menu"
        sx={{ textTransform: "none" }}
      >
        Import / Export
      </Button>
      <Menu
        anchorEl={anchorEl}
        open={anchorEl !== null}
        onClose={() => setAnchorEl(null)}
      >
        <ListSubheader>Export a mechanism</ListSubheader>
        <MenuItem
          disabled={!hasMechanisms}
          onClick={() => openExport("json")}
          data-testid="menu-export-mechanism"
        >
          <ListItemIcon>
            <DownloadIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="Export a mechanism…"
            secondary="MechConfig, MusicBox, KPP or LaTeX"
          />
        </MenuItem>
        <MenuItem
          disabled={!hasMechanisms}
          onClick={() => openExport("latex")}
          data-testid="menu-export-latex"
        >
          <ListItemIcon>
            <ArticleIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="A LaTeX table…"
            secondary="For a paper, with a preview"
          />
        </MenuItem>
        <MenuItem
          disabled={!hasMechanisms}
          onClick={() => openExport("musicbox")}
          data-testid="menu-open-in-musicbox"
        >
          <ListItemIcon>
            <OpenInNewIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="Open in MusicBox Interactive…"
            secondary="Or download a MusicBox configuration"
          />
        </MenuItem>
        <ListSubheader>
          {onImportIntoFamily ? `Import into ${family.name}` : "Import"}
        </ListSubheader>
        <MenuItem
          onClick={() => {
            setAnchorEl(null);
            setImportOpen(true);
          }}
          data-testid="menu-import-mechanism"
        >
          <ListItemIcon>
            <UploadFileIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="A mechanism from a file…"
            secondary="MechConfig JSON or YAML, one mechanism"
          />
        </MenuItem>
      </Menu>
      <ImportMechanismDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        families={
          onImportIntoFamily ? [{ id: family.id, name: family.name }] : []
        }
        initialTarget={family.id}
        loadFamily={async () => family}
        onImport={(outcome) => {
          setImportOpen(false);
          if (outcome.kind === "new") {
            onImportNewFamily(outcome.family);
          } else {
            onImportIntoFamily?.(outcome.imported, outcome.mode);
          }
        }}
      />
      <ExportMechanismDialog
        open={exportFormatId !== null}
        onClose={() => setExportFormatId(null)}
        choices={familyMechanismChoices(family, currentMechanism ?? undefined)}
        initialChoiceId={currentMechanism?.id}
        initialFormatId={exportFormatId ?? undefined}
      />
    </>
  );
};
