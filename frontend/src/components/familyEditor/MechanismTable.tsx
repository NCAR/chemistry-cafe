import { Box, Tooltip, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import { UUID } from "crypto";
import { Mechanism } from "../../types/chemistryModels";
import { useCustomTheme } from "../CustomThemeContext";
import { DataViewFooter, DataViewToolbar } from "./DataViewToolbar";
import { ProblemCount } from "./IssueIndicators";

export type MechanismTableProps = {
  /** The mechanisms that the table shows. */
  mechanisms: Array<Mechanism>;
  /** The number of problems of each mechanism, by mechanism ID. */
  problemsByMechanism: Map<string, number>;
  /** Opens a mechanism when the user clicks its row. */
  onOpen: (id: UUID) => void;
  /** Shows the add button of the toolbar, and calls this when it is clicked. */
  onAdd?: () => void;
};

/** Gives the status text of a mechanism, for example "Verified 2024-05-01". */
const statusOf = (mechanism: Mechanism): string => {
  if (!mechanism.verified) return "Not verified";
  const date = mechanism.verifiedDate?.slice(0, 10);
  return date ? `Verified ${date}` : "Verified";
};

/**
 * The table of the mechanisms of a family. A click on a row opens the
 * mechanism. A family can have many mechanisms, so the table has a search.
 */
export const MechanismTable = ({
  mechanisms,
  problemsByMechanism,
  onOpen,
  onAdd,
}: MechanismTableProps) => {
  const { theme } = useCustomTheme();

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
      field: "status",
      headerName: "Status",
      flex: 1,
      minWidth: 140,
      valueGetter: (_value, row) => statusOf(row),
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
