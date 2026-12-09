import { useEffect, useState } from "react";
import { Box, Button, Modal, TextField, Typography } from "@mui/material";
import { UUID } from "crypto";
import { Species } from "../../types/chemistryModels";
import { modalStyle } from "./modalStyle";
import { PhaseSpeciesTable } from "../familyEditor/PhaseSpeciesTable";

/** The values that the group editor gives to its caller. */
export type GroupEditorValues = {
  name: string;
  description: string | null;
  sortOrder: number | null;
  /** The member species. Only a species group has members. */
  speciesIds: Array<UUID>;
};

type GroupEditorModalProps = {
  open: boolean;
  /** "species" for a species group, "reaction" for a reaction group. */
  kind: "species" | "reaction";
  /** The group to edit. Without it, the modal creates a group. */
  group?: {
    name: string;
    description: string | null;
    sortOrder?: number | null;
    speciesIds?: Array<UUID>;
  };
  /** The species of the family. A species group can contain them. */
  species?: Array<Species>;
  /** Gives true when another group of this kind has the name. */
  isNameTaken: (name: string) => boolean;
  onClose: () => void;
  onSubmit: (values: GroupEditorValues) => void;
};

/**
 * Creates or edits a species group or a reaction group: the name, the
 * description, the sort order, and, for a species group, the member species.
 */
export const GroupEditorModal = ({
  open,
  kind,
  group,
  species = [],
  isNameTaken,
  onClose,
  onSubmit,
}: GroupEditorModalProps) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [speciesIds, setSpeciesIds] = useState<Array<UUID>>([]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [sortOrderError, setSortOrderError] = useState(false);

  useEffect(() => {
    if (open) {
      setName(group?.name ?? "");
      setDescription(group?.description ?? "");
      setSortOrder(
        group?.sortOrder === null || group?.sortOrder === undefined
          ? ""
          : String(group.sortOrder),
      );
      setSpeciesIds(group?.speciesIds ?? []);
      setNameError(null);
      setSortOrderError(false);
    }
  }, [open, group]);

  const noun = kind === "species" ? "Species Group" : "Reaction Group";

  const handleSubmit = () => {
    const groupName = name.trim();
    if (!groupName) {
      setNameError("Name must not be empty.");
      return;
    }
    if (isNameTaken(groupName)) {
      setNameError(`Another ${noun.toLowerCase()} has this name.`);
      return;
    }
    const order = sortOrder.trim() === "" ? null : Number(sortOrder);
    if (order !== null && !Number.isInteger(order)) {
      setSortOrderError(true);
      return;
    }
    onSubmit({
      name: groupName,
      description: description.trim() || null,
      sortOrder: order,
      speciesIds,
    });
  };

  return (
    <Modal open={open} onClose={onClose}>
      {/* A species group has a fixed height, and its table fills the space
          that the other fields leave. The buttons then stay in view. The
          modal scrolls only when the window is too short for the table. */}
      <Box
        sx={kind === "species" ? { ...modalStyle, height: "85vh" } : modalStyle}
        role="menu"
      >
        <Typography color="textPrimary" variant="h5">
          {group ? `Edit ${noun}` : `Create ${noun}`}
        </Typography>
        <TextField
          autoFocus
          error={nameError !== null}
          helperText={nameError ?? undefined}
          slotProps={{ htmlInput: { "aria-label": "Name" } }}
          label="Name"
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(null);
          }}
        />
        <TextField
          slotProps={{ htmlInput: { "aria-label": "Description" } }}
          label="Description"
          multiline
          minRows={2}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <TextField
          error={sortOrderError}
          helperText={
            sortOrderError
              ? "Enter a whole number, or leave the field empty."
              : "A group with a lower number comes first in lists."
          }
          slotProps={{ htmlInput: { "aria-label": "Sort Order" } }}
          label="Sort Order"
          type="number"
          value={sortOrder}
          onChange={(event) => {
            setSortOrder(event.target.value);
            setSortOrderError(false);
          }}
        />
        {kind === "species" && (
          <>
            <Typography color="textPrimary" variant="subtitle1">
              Species
            </Typography>
            <Box sx={{ flex: 1, minHeight: "15em", display: "flex" }}>
              <PhaseSpeciesTable
                species={species}
                memberIds={speciesIds}
                onMembersChange={setSpeciesIds}
                containerNoun="group"
              />
            </Box>
          </>
        )}
        <Box
          sx={{
            display: "flex",
            flexDirection: "row",
            columnGap: "1em",
            flexShrink: 0,
          }}
        >
          <Button
            sx={{ flex: 1 }}
            data-testid="save-group-button"
            color="primary"
            variant="contained"
            onClick={handleSubmit}
          >
            {group ? "Done" : "Create"}
          </Button>
          <Button sx={{ flex: 1 }} variant="outlined" onClick={onClose}>
            Cancel
          </Button>
        </Box>
      </Box>
    </Modal>
  );
};
