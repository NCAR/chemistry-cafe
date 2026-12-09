import { useEffect, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Modal,
  TextField,
  Typography,
} from "@mui/material";
import { UUID } from "crypto";
import { Species } from "../../types/chemistryModels";
import { modalStyle } from "./modalStyle";
import { OtherPropertiesField } from "../OtherPropertiesField";

/** The values that the group editor gives to its caller. */
export type GroupEditorValues = {
  name: string;
  description: string | null;
  sortOrder: number | null;
  /** The member species. Only a species group has members. */
  speciesIds: Array<UUID>;
  otherProperties?: Record<string, unknown>;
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
    otherProperties?: Record<string, unknown>;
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
 * description, the sort order, the other properties, and, for a species group,
 * the member species.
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
  const [otherProperties, setOtherProperties] =
    useState<Record<string, unknown>>();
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
      setOtherProperties(group?.otherProperties);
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
      otherProperties,
    });
  };

  const speciesById = new Map(species.map((s) => [s.id, s]));

  return (
    <Modal open={open} onClose={onClose}>
      <Box sx={modalStyle} role="menu">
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
          <Autocomplete
            multiple
            disableCloseOnSelect
            limitTags={20}
            options={species.map((s) => s.id)}
            value={speciesIds}
            getOptionLabel={(id) => speciesById.get(id)?.name || "<No Name>"}
            onChange={(_event, value) => setSpeciesIds(value)}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Species"
                placeholder="Add species"
                inputProps={{ ...params.inputProps, "aria-label": "Species" }}
              />
            )}
          />
        )}
        <OtherPropertiesField
          noun="group"
          properties={otherProperties}
          onChange={setOtherProperties}
        />
        <Box sx={{ display: "flex", flexDirection: "row", columnGap: "1em" }}>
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
