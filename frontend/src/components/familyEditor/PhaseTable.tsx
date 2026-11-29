import { Fragment, ReactElement, useState } from "react";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import {
  DataGrid,
  GridColDef,
  GridRenderCellParams,
  GridRowId,
  useGridApiRef,
} from "@mui/x-data-grid";
import { UUID } from "crypto";
import { Phase, Species } from "../../types/chemistryModels";
import { useCustomTheme } from "../CustomThemeContext";
import {
  DataViewToolbar,
  SelectionActions,
  useRowSelection,
  useVisibleRows,
} from "./DataViewToolbar";
import {
  countRowsWithIssues,
  ItemIssues,
  problemsBySpecies,
  ProblemsFilter,
  ProblemText,
  rowsToShow,
  unmarkedProblems,
} from "./IssueIndicators";
import { 
  OtherPropertiesModal,
  JsonValue
 } from "../modals/OtherPropertiesModal";
import { otherPropertiesSummary } from "../OtherPropertiesField";


export type PhaseTableProps = {
  /** The phases that the table shows. */
  phases: Array<Phase>;
  /** The species of the family. The Species column shows their names. */
  species: Array<Species>;
  /**
   * Gives the buttons of the Row Actions column for the row with this ID.
   * Without it, the table has no Row Actions column.
   */
  getRowActions?: (id: UUID) => Array<ReactElement>;
  /**
   * Saves a cell edit of the name or the description, and gives the row that
   * the table then shows. Without it, the cells are read-only.
   */
  onRowUpdate?: (updated: Phase, original: Phase) => Phase;
  /** Shows the add button of the toolbar, and calls this when it is clicked. */
  onAdd?: () => void;
  /**
   * Opens the editor of the phase with this ID when its Species cell is
   * double-clicked. Without it, a double-click on the cell does nothing.
   */
  onEdit?: (id: UUID) => void;
  /** The problems of the phases. The table marks the phases that have one. */
  issues?: ItemIssues;
  /**
   * Gives the actions on the selected phases. With it, the table shows a
   * checkbox on each row.
   */
  selectionActions?: SelectionActions;
};

/**
 * The table of phases. The phase editor and the mechanism editor share it, and
 * they differ in the row actions, the add button, and the editing.
 */
export const PhaseTable = ({
  phases,
  species,
  getRowActions,
  onRowUpdate,
  onAdd,
  onEdit,
  issues,
  selectionActions,
}: PhaseTableProps) => {
  const { theme } = useCustomTheme();
  const apiRef = useGridApiRef();
  const { checkboxSelection, selection, setSelection, toolbarActions } =
    useRowSelection(selectionActions);
  const visibleRows = useVisibleRows(apiRef);
  // Without a way to save an edit, the cells are read-only.
  const editable = onRowUpdate !== undefined;
  // Shows only the phases with problems.
  const [onlyProblems, setOnlyProblems] = useState<boolean>(false);
  const problemCount = countRowsWithIssues(phases, issues);
  // The phase whose other properties the modal edits.
  const [otherPropertiesId, setOtherPropertiesId] = useState<UUID | null>(null);
  const otherPropertiesPhase = phases.find(
    (element) => element.id === otherPropertiesId,
  );

  const phaseColumns: GridColDef[] = [
    ...(getRowActions
      ? [
          {
            field: "Row Actions",
            type: "actions" as const,
            headerClassName: "roleDataHeader",
            cellClassName: "actions",
            disableColumnMenu: true,
            getActions: ({ id }: { id: GridRowId }) =>
              getRowActions(id as UUID),
          },
        ]
      : []),
    {
      field: "name",
      headerName: "Name",
      editable,
      flex: 1,
      renderCell: (params: GridRenderCellParams<Phase>) => {
        // The Species column marks the problems of the species of the phase.
        const problems = unmarkedProblems(
          issues?.get(params.row.id),
          (issue) =>
            issue.target?.field === "species" &&
            issue.target.speciesId !== undefined &&
            params.row.speciesIds.includes(issue.target.speciesId as UUID),
        );
        return problems.length > 0 ? (
          <ProblemText title={problems.join(" ")}>{params.value}</ProblemText>
        ) : (
          params.value
        );
      },
    },
    {
      field: "description",
      headerName: "Description",
      editable,
      flex: 1,
      renderCell: (params: GridRenderCellParams<Phase>) => (
        <Typography noWrap title={params.value || ""}>
          {params.value || "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "speciesIds",
      headerName: "Species",
      flex: 2,
      sortable: false,
      valueGetter: (_value, row: Phase) =>
        row.speciesIds
          .map(
            (id) =>
              species.find((element) => element.id === id)?.name ?? "<Unknown>",
          )
          .join(", "),
      renderCell: (params: GridRenderCellParams<Phase>) => {
        const problems = problemsBySpecies(issues?.get(params.row.id), [
          "species",
        ]);
        if (problems.size === 0) {
          return (
            <Typography noWrap title={String(params.value || "")}>
              {params.value || "<None>"}
            </Typography>
          );
        }
        // The species with a problem show in red, with the problem as a tooltip.
        return (
          <Typography noWrap>
            {params.row.speciesIds.map((id, index) => (
              <Fragment key={`${id}-${index}`}>
                {index > 0 && ", "}
                {problems.has(id) ? (
                  <ProblemText title={problems.get(id)?.join(" ")}>
                    {species.find((element) => element.id === id)?.name ??
                      "<Unknown>"}
                  </ProblemText>
                ) : (
                  (species.find((element) => element.id === id)?.name ??
                  "<Unknown>")
                )}
              </Fragment>
            ))}
          </Typography>
        );
      },
    },
    {
      field: "otherProperties",
      headerName: "Other Properties",
      flex: 1.5,
      minWidth: 200,
      sortable: false,
      valueGetter: (_value, row: Phase) =>
        otherPropertiesSummary(row.otherProperties),
      renderCell: (params: GridRenderCellParams<Phase>) => (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            columnGap: 0.5,
            width: "100%",
            minWidth: 0,
          }}
        >
          <Typography
            variant="body2"
            color={params.value ? "textSecondary" : "text.disabled"}
            noWrap
            title={params.value || ""}
            sx={{ flex: 1, minWidth: 0 }}
          >
            {params.value || "<None>"}
          </Typography>
          {editable && (
            <Tooltip title="Edit other properties" disableInteractive>
              <IconButton
                size="small"
                aria-label="Edit other properties"
                data-testid="edit-other-properties-button"
                onClick={() => setOtherPropertiesId(params.id as UUID)}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      ),
    },
  ];

  return (
    <>
      <DataGrid
        apiRef={apiRef}
        // The search replaces the filter panel. The free DataGrid allows only
        // one filter condition at a time.
        disableColumnFilter
        getRowId={(row: Phase) => row.id}
        initialState={{
          density: "compact",
          pagination: { paginationModel: { pageSize: 20 } },
        }}
        rows={rowsToShow(phases, issues, onlyProblems && problemCount > 0)}
        columns={phaseColumns}
        processRowUpdate={onRowUpdate}
        // A double-click on the species opens the phase editor, and one on the
        // other properties opens the modal to edit them, or only to view them
        // when the table is read-only. The name and the description use the
        // in-cell edit.
        onCellDoubleClick={(params) => {
          if (params.field === "otherProperties") {
            setOtherPropertiesId(params.id as UUID);
            return;
          }
          if (params.field !== "speciesIds") {
            return;
          }
          onEdit?.(params.id as UUID);
        }}
        pageSizeOptions={[5, 10, 20, 100]}
        checkboxSelection={checkboxSelection}
        rowSelectionModel={selection}
        onRowSelectionModelChange={setSelection}
        disableVirtualization
        sx={{
          flex: 1,
          "& .MuiDataGrid-cell": {
            display: "flex",
            alignItems: "center",
          },
          ".MuiDataGrid-columnHeaderTitle": {
            fontFamily: theme.typography.fontFamily,
          },
          ".MuiDataGrid-overlay": {
            fontFamily: theme.typography.fontFamily,
          },
        }}
        slots={{ toolbar: DataViewToolbar }}
        slotProps={{
          toolbar: {
            addLabel: "Add Phase",
            addTooltip: "Add phase to family",
            addTestId: "add-phase-button",
            onAdd,
            searchPlaceholder: "Search phases",
            filters: (
              <ProblemsFilter
                count={problemCount}
                selected={onlyProblems}
                onChange={setOnlyProblems}
              />
            ),
            selectionActions: toolbarActions,
            visibleCount: visibleRows.length,
            totalCount: phases.length,
          },
        }}
      />
      <OtherPropertiesModal
        open={otherPropertiesPhase !== undefined}
        properties={otherPropertiesPhase?.otherProperties}
        readOnly={!editable}
        onClose={() => setOtherPropertiesId(null)}
        onSubmit={(otherProperties: Record<string, JsonValue>) => {
          if (otherPropertiesPhase) {
            onRowUpdate?.(
              { ...otherPropertiesPhase, otherProperties },
              otherPropertiesPhase,
            );
          }
        }}
      />
    </>
  );
};
