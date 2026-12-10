import { ReactElement, useRef, useState } from "react";
import { Box, Chip, Tooltip, Typography } from "@mui/material";
import {
  DataGrid,
  GridColDef,
  GridEditBooleanCell,
  GridEditInputCell,
  GridFilterModel,
  GridPreProcessEditCellProps,
  GridRenderCellParams,
  GridRowId,
  GridRenderEditCellParams,
  gridStringOrNumberComparator,
  useGridApiRef,
} from "@mui/x-data-grid";
import { UUID } from "crypto";
import { Family, Species, SpeciesGroup } from "../../types/chemistryModels";
import { sortGroups } from "../../helpers/groups";
import { speciesExclusiveConflict } from "../../helpers/editorHelpers";
import { useCustomTheme } from "../CustomThemeContext";
import {
  DataViewFooter,
  DataViewToolbar,
  SelectionActions,
  useRowSelection,
} from "./DataViewToolbar";
import {
  countRowsWithIssues,
  ItemIssues,
  ProblemsFilter,
  ProblemText,
  rowsToShow,
} from "./IssueIndicators";
import {
  OtherPropertiesModal,
  JsonValue,
} from "../modals/OtherPropertiesModal";
import { otherPropertiesColumn } from "../OtherPropertiesField";
import { searchRank } from "../../helpers/searchRank";

const EXCLUSIVE_OPTION_MESSAGE =
  "Only one of constant concentration, constant mixing ratio, or third body may be set.";

const exclusiveOptionPreProcess =
  (field: keyof Species) => (params: GridPreProcessEditCellProps) => {
    const candidate = { ...params.row, [field]: params.props.value };
    return {
      ...params.props,
      error: speciesExclusiveConflict(candidate)
        ? EXCLUSIVE_OPTION_MESSAGE
        : undefined,
    };
  };

// Edit cells that surface the mutual-exclusion error as a tooltip.
const ExclusiveNumberEditCell = (props: GridRenderEditCellParams) => {
  const { error } = props as unknown as { error?: string };
  return (
    <Tooltip open={Boolean(error)} title={error ?? ""} arrow placement="top">
      <GridEditInputCell {...props} />
    </Tooltip>
  );
};

const ExclusiveBooleanEditCell = (props: GridRenderEditCellParams) => {
  const { error } = props as unknown as { error?: string };
  return (
    <Tooltip open={Boolean(error)} title={error ?? ""} arrow placement="top">
      <GridEditBooleanCell {...props} />
    </Tooltip>
  );
};

/** The column that shows the species groups of each species as chips. */
const groupsColumn = (groups: Array<SpeciesGroup>): GridColDef<Species> => {
  const groupsOf = (speciesId: UUID) =>
    groups.filter((group) => group.speciesIds.includes(speciesId));
  return {
    field: "groups",
    headerName: "Groups",
    flex: 1,
    minWidth: 140,
    sortable: false,
    valueGetter: (_value, row) =>
      groupsOf(row.id)
        .map((group) => group.name)
        .join(", "),
    renderCell: (params: GridRenderCellParams<Species>) => (
      <Box
        sx={{ display: "flex", gap: 0.5, overflow: "hidden" }}
        title={String(params.value ?? "")}
      >
        {groupsOf(params.row.id).map((group) => (
          <Chip key={group.id} label={group.name} size="small" />
        ))}
      </Box>
    ),
  };
};

export type SpeciesTableProps = {
  /** The species that the table shows. */
  species: Array<Species>;
  /**
   * Gives the buttons of the Row Actions column for the row with this ID.
   * Without it, the table has no Row Actions column.
   */
  getRowActions?: (id: UUID) => Array<ReactElement>;
  /** Saves a cell edit. Without it, the cells are read-only. */
  onRowUpdate?: (species: Species) => void;
  /** Shows the add button of the toolbar, and calls this when it is clicked. */
  onAdd?: () => void;
  /** Shows the import button of the toolbar, and calls this when it is clicked. */
  onImport?: () => void;
  /** Opens the box for a pasted list of species names. */
  onImportList?: () => void;
  /** Shows the import button of the toolbar, and calls this when it is clicked. */
  onExport?: () => void;
  /** The problems of the species. The table marks the species that have one. */
  issues?: ItemIssues;
  /**
   * Gives the actions on the selected species. With it, the table shows a
   * checkbox on each row.
   */
  selectionActions?: SelectionActions;
  /**
   * The species groups of the family. With them, the table shows a Groups
   * column with the groups of each species.
   */
  speciesGroups?: Array<SpeciesGroup>;
};

/**
 * The table of species. The species editor and the mechanism editor share it,
 * and they differ in the row actions, the add button, and the editing.
 */
export const SpeciesTable = ({
  species,
  getRowActions,
  onRowUpdate,
  onAdd,
  onImport,
  onImportList,
  onExport,
  issues,
  selectionActions,
  speciesGroups,
}: SpeciesTableProps) => {
  const { theme } = useCustomTheme();
  const apiRef = useGridApiRef();
  const { checkboxSelection, selection, setSelection, toolbarActions } =
    useRowSelection(selectionActions);
  // Without a way to save an edit, the cells are read-only.
  const editable = onRowUpdate !== undefined;
  // Shows only the species with problems.
  const [onlyProblems, setOnlyProblems] = useState<boolean>(false);
  const problemCount = countRowsWithIssues(species, issues);
  // The species whose other properties the modal edits.
  const [otherPropertiesId, setOtherPropertiesId] = useState<UUID | null>(null);
  const otherPropertiesSpecies = species.find(
    (element) => element.id === otherPropertiesId,
  );
  // The words of the search. While the user searches, the name sort puts
  // the best name matches first, so that "M" shows the species M at the top.
  const searchWords = useRef<Array<string>>([]);

  /** Sorts by name again for a new search, and by name only when it ends. */
  const handleFilterModelChange = (model: GridFilterModel) => {
    const words = (model.quickFilterValues ?? [])
      .map(String)
      .filter((word) => word !== "");
    if (words.join(" ") === searchWords.current.join(" ")) return;
    searchWords.current = words;
    if (words.length > 0) {
      apiRef.current.setSortModel([{ field: "name", sort: "asc" }]);
    }
    apiRef.current.applySorting();
  };

  const speciesColumns: GridColDef[] = [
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
      type: "string",
      flex: 1,
      // The best matches stay first in both sort directions. Only the name
      // order changes with the direction.
      getSortComparator: (direction) => {
        const sign = direction === "desc" ? -1 : 1;
        return (a, b, paramsA, paramsB) => {
          const words = searchWords.current;
          const byRank =
            words.length > 0
              ? searchRank(String(a ?? ""), words) -
                searchRank(String(b ?? ""), words)
              : 0;
          return (
            byRank ||
            sign * gridStringOrNumberComparator(a, b, paramsA, paramsB)
          );
        };
      },
      renderCell: (params: GridRenderCellParams<Species>) => {
        const problems = issues?.get(params.row.id) ?? [];
        return (
          <Typography
            variant="body1"
            sx={{
              color: params.value
                ? theme.palette.text.primary
                : theme.palette.text.disabled,
            }}
          >
            {problems.length > 0 ? (
              <ProblemText
                title={problems.map((issue) => issue.message).join(" ")}
              >
                {params.value || "<Empty>"}
              </ProblemText>
            ) : (
              params.value || "<Empty>"
            )}
          </Typography>
        );
      },
    },
    {
      field: "description",
      headerName: "Description",
      editable,
      type: "string",
      flex: 1,
      renderCell: (params: GridRenderCellParams<Family>) => (
        <Typography
          variant="body1"
          sx={{
            color: params.value
              ? theme.palette.text.primary
              : theme.palette.text.disabled,
          }}
        >
          {params.value || "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "absoluteTolerance",
      headerName: "Absolute Tolerance [mol m-3]",
      editable,
      type: "number",
      flex: 1,
      renderCell: (params: GridRenderCellParams<Family>) => (
        <Typography
          variant="body1"
          sx={{
            color: params.value
              ? theme.palette.text.primary
              : theme.palette.text.disabled,
          }}
        >
          {params.value ?? "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "constantConcentration",
      headerName: "Constant Concentration [mol m-3]",
      editable,
      type: "number",
      flex: 1,
      preProcessEditCellProps: exclusiveOptionPreProcess(
        "constantConcentration",
      ),
      renderEditCell: (params) => <ExclusiveNumberEditCell {...params} />,
      renderCell: (params: GridRenderCellParams<Family>) => (
        <Typography
          variant="body1"
          sx={{
            color: params.value
              ? theme.palette.text.primary
              : theme.palette.text.disabled,
          }}
        >
          {params.value ?? "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "constantMixingRatio",
      headerName: "Constant Mixing Ratio [mol mol-1]",
      editable,
      type: "number",
      flex: 1,
      preProcessEditCellProps: exclusiveOptionPreProcess("constantMixingRatio"),
      renderEditCell: (params) => <ExclusiveNumberEditCell {...params} />,
      renderCell: (params: GridRenderCellParams<Family>) => (
        <Typography
          variant="body1"
          sx={{
            color: params.value
              ? theme.palette.text.primary
              : theme.palette.text.disabled,
          }}
        >
          {params.value ?? "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "molecularWeight",
      headerName: "Molecular Weight [kg mol-1]",
      editable,
      type: "number",
      flex: 1,
      renderCell: (params: GridRenderCellParams<Family>) => (
        <Typography
          variant="body1"
          sx={{
            color: params.value
              ? theme.palette.text.primary
              : theme.palette.text.disabled,
          }}
        >
          {params.value ?? "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "isThirdBody",
      headerName: "Third Body (M)",
      editable,
      type: "boolean",
      flex: 1,
      preProcessEditCellProps: exclusiveOptionPreProcess("isThirdBody"),
      renderEditCell: (params) => <ExclusiveBooleanEditCell {...params} />,
    },
    ...(speciesGroups
      ? [groupsColumn(sortGroups(speciesGroups)) as GridColDef]
      : []),
    otherPropertiesColumn<Species>(),
  ];

  return (
    <>
      <DataGrid
        apiRef={apiRef}
        // The search replaces the filter panel. The free DataGrid allows only
        // one filter condition at a time.
        disableColumnFilter
        getRowId={(row) => row.id}
        onFilterModelChange={handleFilterModelChange}
        editMode="cell"
        // A double-click on the other properties opens the modal to edit them,
        // or only to view them when the table is read-only. The other cells
        // use the in-cell edit.
        onCellDoubleClick={(params) => {
          if (params.field === "otherProperties") {
            setOtherPropertiesId(params.id as UUID);
          }
        }}
        processRowUpdate={(updatedRow: Species) => {
          onRowUpdate?.(updatedRow);
          return updatedRow;
        }}
        initialState={{
          density: "compact",
          pagination: { paginationModel: { pageSize: 20 } },
          sorting: { sortModel: [{ field: "name", sort: "asc" }] },
        }}
        rows={rowsToShow(species, issues, onlyProblems && problemCount > 0)}
        columns={speciesColumns}
        pageSizeOptions={[5, 10, 20, 100]}
        disableRowSelectionOnClick
        checkboxSelection={checkboxSelection}
        rowSelectionModel={selection}
        onRowSelectionModelChange={setSelection}
        disableVirtualization // Enables DataGrid to be rendered in testing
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
        slots={{ toolbar: DataViewToolbar, footer: DataViewFooter }}
        slotProps={{
          footer: { totalCount: species.length },
          toolbar: {
            addLabel: "Add Species",
            addTooltip: "Add species to family",
            addTestId: "add-species-button",
            onAdd,
            importLabel: "Import",
            importTooltip: "Import species from a CSV file or a list of names",
            importTestId: "import-species-button",
            onImport,
            importOptions: onImportList
              ? [
                  {
                    label: "From a list of names",
                    onClick: onImportList,
                    testId: "import-species-list",
                  },
                ]
              : undefined,
            exportLabel: "Export",
            exportTooltip: "Export the species to a CSV file",
            exportTestId: "export-species-button",
            onExport,
            searchPlaceholder: "Search species",
            filters: (
              <ProblemsFilter
                count={problemCount}
                selected={onlyProblems}
                onChange={setOnlyProblems}
              />
            ),
            selectionActions: toolbarActions,
          },
        }}
      />
      <OtherPropertiesModal
        open={otherPropertiesSpecies !== undefined}
        properties={otherPropertiesSpecies?.otherProperties}
        readOnly={!editable}
        item="species"
        onClose={() => setOtherPropertiesId(null)}
        onSubmit={(otherProperties: Record<string, JsonValue>) => {
          if (otherPropertiesSpecies) {
            onRowUpdate?.({ ...otherPropertiesSpecies, otherProperties });
          }
        }}
      />
    </>
  );
};
