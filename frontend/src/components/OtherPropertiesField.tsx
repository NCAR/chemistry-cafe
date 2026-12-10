import { useState } from "react";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import { GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import EditIcon from "@mui/icons-material/Edit";
import VisibilityIcon from "@mui/icons-material/Visibility";
import {
  OtherProperties,
  OtherPropertiesModal,
} from "./modals/OtherPropertiesModal";
import type { OtherPropertiesItem } from "./modals/otherProperties/ModelTabs";

// Shows each other property as "__key = value". A nested value shows as JSON.
export const otherPropertiesSummary = (
  properties?: Record<string, unknown> | null,
): string =>
  Object.entries(properties ?? {})
    .map(([key, value]) => {
      const text =
        typeof value === "string" ? value || '""' : JSON.stringify(value);
      return `__${key} = ${text ?? "null"}`;
    })
    .join(", ");

/**
 * The Other Properties column of a table. The cell shows the summary of the
 * properties. The table opens the modal when the cell is double-clicked.
 */
export const otherPropertiesColumn = <
  T extends { otherProperties?: Record<string, unknown> | null },
>(): GridColDef => ({
  field: "otherProperties",
  headerName: "Other Properties",
  flex: 1.5,
  minWidth: 200,
  sortable: false,
  valueGetter: (_value, row: T) => otherPropertiesSummary(row.otherProperties),
  renderCell: (params: GridRenderCellParams) => (
    <Typography
      variant="body2"
      color={params.value ? "textSecondary" : "text.disabled"}
      noWrap
      title={params.value || ""}
    >
      {params.value || "<None>"}
    </Typography>
  ),
});

type OtherPropertiesFieldProps = {
  /** The other properties that the item has now. */
  properties?: Record<string, unknown> | null;
  /** Gets all of the properties when the user saves them in the modal. */
  onChange: (properties: OtherProperties) => void;
  /** What the properties belong to, for example "species". */
  noun: string;
  /** Opens the modal only to view the properties. There is no editing. */
  readOnly?: boolean;
  /** The kind of item, so the modal shows the model tabs of that kind. */
  item?: OtherPropertiesItem;
};

/**
 * The Other Properties section of an editor: the summary of the properties
 * and a button that opens the modal to edit them. The editor keeps the new
 * properties in its draft, and saves them with its own save button.
 */
export const OtherPropertiesField = ({
  properties,
  onChange,
  noun,
  readOnly = false,
  item,
}: OtherPropertiesFieldProps) => {
  const [open, setOpen] = useState<boolean>(false);
  const summary = otherPropertiesSummary(properties);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", rowGap: "0.3em" }}>
      <Box sx={{ display: "flex", alignItems: "center", columnGap: 0.5 }}>
        <Typography color="textPrimary" variant="subtitle2">
          Other Properties
        </Typography>
        <Tooltip
          title={readOnly ? "View other properties" : "Edit other properties"}
          disableInteractive
        >
          <IconButton
            size="small"
            color="primary"
            aria-label={`${readOnly ? "View" : "Edit"} ${noun} other properties`}
            data-testid={`edit-${noun}-other-properties`}
            onClick={() => setOpen(true)}
          >
            {readOnly ? (
              <VisibilityIcon fontSize="small" />
            ) : (
              <EditIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>
      </Box>
      <Typography
        variant="body2"
        color={summary ? "textSecondary" : "text.disabled"}
        sx={{ overflowWrap: "anywhere" }}
      >
        {summary || "<None>"}
      </Typography>
      <OtherPropertiesModal
        open={open}
        properties={properties ?? undefined}
        readOnly={readOnly}
        item={item}
        onClose={() => setOpen(false)}
        onSubmit={onChange}
      />
    </Box>
  );
};
