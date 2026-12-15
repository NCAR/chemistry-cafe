import { Box, Tooltip, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import { UUID } from "crypto";
import {
  Mechanism,
  VerifiedMechanismVersion,
} from "../../types/chemistryModels";
import { versionsOfMechanism } from "../../helpers/verifiedVersions";
import { useCustomTheme } from "../CustomThemeContext";
import { DataViewFooter, DataViewToolbar } from "./DataViewToolbar";
import { ProblemCount } from "./IssueIndicators";

export type MechanismTableProps = {
  /** The mechanisms that the table shows. */
  mechanisms: Array<Mechanism>;
  /** The verified versions of the family. */
  verifiedVersions: Array<VerifiedMechanismVersion>;
  /** The number of problems of each mechanism, by mechanism ID. */
  problemsByMechanism: Map<string, number>;
  /** Opens a mechanism when the user clicks its row. */
  onOpen: (id: UUID) => void;
  /** Shows the add button of the toolbar, and calls this when it is clicked. */
  onAdd?: () => void;
};

/**
 * Gives the text of the verified versions column, for example
 * "3 (newest 2024-05-01)", or "None".
 */
export const verifiedVersionsText = (
  versions: Array<VerifiedMechanismVersion>,
): string => {
  if (versions.length === 0) return "None";
  const newest = versions
    .map((v) => v.verifiedDate)
    .reduce((a, b) => (a > b ? a : b))
    .slice(0, 10);
  return `${versions.length} (newest ${newest})`;
};

/**
 * The table of the mechanisms of a family. A click on a row opens the
 * mechanism. A family can have many mechanisms, so the table has a search.
 */
export const MechanismTable = ({
  mechanisms,
  verifiedVersions,
  problemsByMechanism,
  onOpen,
  onAdd,
}: MechanismTableProps) => {
  const { theme } = useCustomTheme();

  // Archived versions are hidden from the count.
  const versionsOf = (mechanism: Mechanism) =>
    versionsOfMechanism(verifiedVersions, mechanism).filter(
      (v) => !v.isArchived,
    );

  const columns: Array<GridColDef<Mechanism>> = [
    {
      field: "name",
      headerName: "Name",
      flex: 1.5,
      minWidth: 160,
      valueGetter: (_value, row) => row.name || "<No Name>",
    },
    {
      field: "description",
      headerName: "Description",
      flex: 2,
      minWidth: 160,
      renderCell: (params: GridRenderCellParams<Mechanism>) => (
        <Typography noWrap title={params.value || ""}>
          {params.value || "<Empty>"}
        </Typography>
      ),
    },
    {
      field: "speciesCount",
      headerName: "Species",
      type: "number",
      flex: 0.75,
      minWidth: 100,
      align: "left",
      headerAlign: "left",
      valueGetter: (_value, row) => row.speciesIds.length,
    },
    {
      field: "reactionCount",
      headerName: "Reactions",
      type: "number",
      flex: 0.75,
      minWidth: 110,
      align: "left",
      headerAlign: "left",
      valueGetter: (_value, row) => row.reactionIds.length,
    },
    {
      field: "verifiedVersions",
      headerName: "Verified versions",
      type: "number",
      flex: 1.25,
      minWidth: 170,
      align: "left",
      headerAlign: "left",
      valueGetter: (_value, row) => versionsOf(row).length,
      renderCell: (params: GridRenderCellParams<Mechanism>) =>
        verifiedVersionsText(versionsOf(params.row)),
    },
    {
      field: "problems",
      headerName: "Problems",
      type: "number",
      flex: 0.75,
      minWidth: 110,
      align: "left",
      headerAlign: "left",
      valueGetter: (_value, row) => problemsByMechanism.get(row.id) ?? 0,
      renderCell: (params: GridRenderCellParams<Mechanism>) => (
        <ProblemCount count={params.value} />
      ),
    },
  ];

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        rowGap: 2,
        height: "100%",
        overflowY: "auto",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", columnGap: "0.5rem" }}>
        <Typography color="textPrimary" variant="h6">
          Mechanisms
        </Typography>
        <Tooltip title="A mechanism is a part of the family: some of its species, reactions, and phases. It represents an analytical model.">
          <HelpOutlineIcon fontSize="small" />
        </Tooltip>
      </Box>
      <DataGrid
        disableColumnFilter
        disableRowSelectionOnClick
        getRowId={(row: Mechanism) => row.id}
        initialState={{
          density: "compact",
          pagination: { paginationModel: { pageSize: 20 } },
          sorting: { sortModel: [{ field: "name", sort: "asc" }] },
        }}
        rows={mechanisms}
        columns={columns}
        onRowClick={(params) => onOpen(params.id as UUID)}
        pageSizeOptions={[5, 10, 20, 100]}
        disableVirtualization
        sx={{
          "& .MuiDataGrid-cell": { display: "flex", alignItems: "center" },
          "& .MuiDataGrid-row": { cursor: "pointer" },
          ".MuiDataGrid-columnHeaderTitle": {
            fontFamily: theme.typography.fontFamily,
          },
          ".MuiDataGrid-overlay": {
            fontFamily: theme.typography.fontFamily,
          },
        }}
        slots={{ toolbar: DataViewToolbar, footer: DataViewFooter }}
        slotProps={{
          footer: { totalCount: mechanisms.length },
          toolbar: {
            addLabel: "Create Mechanism",
            addTooltip: "Create a new mechanism in this family",
            addTestId: "create-mechanism-button",
            onAdd,
            searchPlaceholder: "Search mechanisms",
          },
        }}
      />
    </Box>
  );
};
