import { useState } from "react";
import { Typography } from "@mui/material";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import { UUID } from "crypto";
import { ReactionGroup, SpeciesGroup } from "../../types/chemistryModels";
import { useCustomTheme } from "../CustomThemeContext";
import {
  DataViewFooter,
  DataViewToolbar,
  SelectionActions,
  useRowSelection,
} from "./DataViewToolbar";
import {
  OtherPropertiesModal,
  JsonValue,
} from "../modals/OtherPropertiesModal";
import { otherPropertiesColumn } from "../OtherPropertiesField";

type Group = SpeciesGroup | ReactionGroup;

export type GroupTableProps<T extends Group> = {
  /** "species" for species groups, "reaction" for reaction groups. */
  kind: "species" | "reaction";
  /** The groups that the table shows, in their sort order. */
  groups: Array<T>;
  /** Gives the number of species or reactions in the group. */
  countOf: (group: T) => number;
  /**
   * Saves a cell edit of the name, the description, or the sort order, and
   * gives the row that the table then shows. Without it, the cells are
   * read-only.
   */
  onRowUpdate?: (updated: T, original: T) => T;
  /** Shows the add button of the toolbar, and calls this when it is clicked. */
  onAdd?: () => void;
  /** Opens the editor of the group when its count cell is double-clicked. */
  onEdit?: (id: UUID) => void;
  /** Gives the actions on the selected groups. */
  selectionActions?: SelectionActions;
};

/** The table of the species groups or of the reaction groups of a family. */
export const GroupTable = <T extends Group>({
  kind,
  groups,
  countOf,
  onRowUpdate,
  onAdd,
  onEdit,
  selectionActions,
}: GroupTableProps<T>) => {
  const { theme } = useCustomTheme();
  const { checkboxSelection, selection, setSelection, toolbarActions } =
    useRowSelection(selectionActions);
  const editable = onRowUpdate !== undefined;
  const [otherPropertiesId, setOtherPropertiesId] = useState<UUID | null>(null);
  const otherPropertiesGroup = groups.find(
    (group) => group.id === otherPropertiesId,
  );
  const members = kind === "species" ? "Species" : "Reactions";

  const columns: GridColDef[] = [
    {
      field: "sortOrder",
      headerName: "Order",
      type: "number",
      editable,
      width: 90,
      align: "left",
      headerAlign: "left",
    },
    { field: "name", headerName: "Name", editable, flex: 1 },
    {
      field: "description",
      headerName: "Description",
      editable,
      flex: 2,
      renderCell: (params: GridRenderCellParams<T>) => (
        <Typography noWrap title={params.value || ""}>
          {params.value || "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "count",
      headerName: members,
      type: "number",
      width: 110,
      align: "left",
      headerAlign: "left",
      valueGetter: (_value, row: T) => countOf(row),
    },
    otherPropertiesColumn<T>(),
  ];

  return (
    <>
      <DataGrid
        disableColumnFilter
        getRowId={(row: T) => row.id}
        initialState={{
          density: "compact",
          pagination: { paginationModel: { pageSize: 20 } },
        }}
        rows={groups}
        columns={columns}
        processRowUpdate={onRowUpdate}
        // A double-click on the count opens the group editor, and one on the
        // other properties opens the modal to edit them. The other cells use
        // the in-cell edit.
        onCellDoubleClick={(params) => {
          if (params.field === "otherProperties") {
            setOtherPropertiesId(params.id as UUID);
          } else if (params.field === "count") {
            onEdit?.(params.id as UUID);
          }
        }}
        pageSizeOptions={[5, 10, 20, 100]}
        checkboxSelection={checkboxSelection}
        rowSelectionModel={selection}
        onRowSelectionModelChange={setSelection}
        disableVirtualization
        sx={{
          "& .MuiDataGrid-cell": { display: "flex", alignItems: "center" },
          ".MuiDataGrid-columnHeaderTitle": {
            fontFamily: theme.typography.fontFamily,
          },
          ".MuiDataGrid-overlay": {
            fontFamily: theme.typography.fontFamily,
          },
        }}
        slots={{ toolbar: DataViewToolbar, footer: DataViewFooter }}
        slotProps={{
          footer: { totalCount: groups.length },
          toolbar: {
            addLabel:
              kind === "species" ? "Add Species Group" : "Add Reaction Group",
            addTooltip: `Add ${kind} group to family`,
            addTestId: `add-${kind}-group-button`,
            onAdd,
            searchPlaceholder: `Search ${kind} groups`,
            selectionActions: toolbarActions,
          },
        }}
      />
      <OtherPropertiesModal
        open={otherPropertiesGroup !== undefined}
        properties={otherPropertiesGroup?.otherProperties}
        readOnly={!editable}
        onClose={() => setOtherPropertiesId(null)}
        onSubmit={(otherProperties: Record<string, JsonValue>) => {
          if (otherPropertiesGroup) {
            onRowUpdate?.(
              { ...otherPropertiesGroup, otherProperties },
              otherPropertiesGroup,
            );
          }
        }}
      />
    </>
  );
};
