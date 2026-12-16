import { useState } from "react";
import { Button } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import HistoryIcon from "@mui/icons-material/History";
import { ConfirmActionModal } from "../modals/ConfirmActionModal";

/** Opens the editor of the one selected row. */
export const EditSelectedButton = ({
  onClick,
  testId,
  disabled,
}: {
  onClick: () => void;
  testId: string;
  /** True when the selection is not exactly one row. */
  disabled?: boolean;
}) => (
  <Button
    size="small"
    variant="outlined"
    startIcon={<EditIcon />}
    data-testid={testId}
    onClick={onClick}
    disabled={disabled}
  >
    Edit
  </Button>
);

/** Opens the history modal of the one selected row. */
export const HistorySelectedButton = ({
  onClick,
  testId,
  disabled,
}: {
  onClick: () => void;
  testId?: string;
  /** True when the selection is not exactly one row. */
  disabled?: boolean;
}) => (
  <Button
    size="small"
    variant="outlined"
    startIcon={<HistoryIcon />}
    data-testid={testId ?? "history-selected-button"}
    onClick={onClick}
    disabled={disabled}
  >
    History
  </Button>
);

/**
 * Deletes the selected rows. With a message, the user confirms first. Without
 * a message, the rows go at once.
 */
export const DeleteSelectedButton = ({
  message,
  onDelete,
  testId,
  disabled,
  label = "Delete",
}: {
  /** Tells the user what the deletion removes. */
  message?: string;
  onDelete: () => void;
  testId: string;
  /** True when no rows are selected. */
  disabled?: boolean;
  /**
   * The text of the button and of the confirm button. Use "Remove" when the
   * rows leave a list but stay in the family.
   */
  label?: string;
}) => {
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        color="error"
        startIcon={<DeleteIcon />}
        data-testid={testId}
        onClick={() =>
          message === undefined ? onDelete() : setConfirmOpen(true)
        }
        disabled={disabled}
      >
        {label}
      </Button>
      <ConfirmActionModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onAction={() => {
          setConfirmOpen(false);
          onDelete();
        }}
        message={message ?? ""}
        subtitle="Are you sure you want to continue?"
        confirmColor="error"
        confirmLabel={label}
      />
    </>
  );
};

/** Gives "1 reaction" or "3 reactions", for example. */
export const countOf = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;
