import { useEffect, useState } from "react";
import { Box, Button, Modal, TextField, Typography } from "@mui/material";
import { splitSpeciesNames } from "../../helpers/editorHelpers";
import { modalStyle } from "./modalStyle";

type SpeciesListModalProps = {
  open: boolean;
  onClose: () => void;
  /** Gets the pasted text when the user clicks Add. */
  onSubmit: (text: string) => void;
};

/**
 * A text box for a list of species names, for example "O3 NO NO2 OH". Each
 * name becomes a species.
 */
export const SpeciesListModal = ({
  open,
  onClose,
  onSubmit,
}: SpeciesListModalProps) => {
  const [text, setText] = useState("");

  useEffect(() => {
    if (open) setText("");
  }, [open]);

  const count = splitSpeciesNames(text).length;

  return (
    <Modal open={open} onClose={onClose}>
      <Box sx={modalStyle} data-testid="species-list-modal">
        <Typography color="textPrimary" variant="h5">
          Add Species From a List
        </Typography>
        <Typography color="textSecondary" variant="body2">
          Paste or type the names. Use spaces, commas, or line breaks between
          the names. A name that is already in the family is skipped.
        </Typography>
        <TextField
          autoFocus
          color="primary"
          label="Species names"
          placeholder="O3 NO NO2 OH"
          multiline
          minRows={4}
          value={text}
          onChange={(event) => setText(event.target.value)}
          slotProps={{ htmlInput: { "aria-label": "Species names" } }}
        />
        <Typography color="textSecondary" variant="caption">
          {count === 1 ? "1 name" : `${count} names`}
        </Typography>
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="contained"
            disabled={count === 0}
            onClick={() => onSubmit(text)}
            data-testid="species-list-add"
          >
            Add
          </Button>
        </Box>
      </Box>
    </Modal>
  );
};
