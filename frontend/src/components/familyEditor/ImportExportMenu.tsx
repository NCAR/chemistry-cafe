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
import React, { useState } from "react";
import { Family, Mechanism } from "../../types/chemistryModels";
import { ExportMechanismDialog } from "../ExportMechanismDialog";
import { familyMechanismChoices } from "../ExportMechanismButton";

type ImportExportMenuProps = {
  family: Family;
  /** The mechanism that the editor shows, if any. The dialog selects it. */
  currentMechanism?: Mechanism | null;
};

/**
 * The Import / Export button of the family editor. Each menu item opens a
 * dialog with the current mechanism selected.
 */
export const ImportExportMenu: React.FC<ImportExportMenuProps> = ({
  family,
  currentMechanism,
}) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  // The format that the export dialog opens with, or null when it is closed.
  const [exportFormatId, setExportFormatId] = useState<string | null>(null);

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
            secondary="MechConfig or MusicBox"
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
      </Menu>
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
