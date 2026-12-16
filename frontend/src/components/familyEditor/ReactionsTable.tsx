import { ReactElement, ReactNode, useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Popover,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import FunctionsIcon from "@mui/icons-material/Functions";
import {
  DataGrid,
  GridColDef,
  GridColumnVisibilityModel,
  GridRenderCellParams,
  GridRowId,
  useGridApiRef,
} from "@mui/x-data-grid";
import {
  Mechanism,
  Phase,
  Reaction,
  reactionAttributeOptions,
  ReactionGroup,
  ReactionTypeName,
  Species,
} from "../../types/chemistryModels";
import {
  reactionToString,
  reactionTypeToString,
} from "../../helpers/stringify";
import { useCustomTheme } from "../CustomThemeContext";
import { UUID } from "crypto";
import { equationMatchesSearch } from "../../helpers/equationSearch";
import {
  DataViewFooter,
  DataViewToolbar,
  SelectionActions,
  useRowSelection,
  useVisibleRows,
} from "./DataViewToolbar";
import { EquationText, reactionReactants } from "../EquationText";
import {
  countRowsWithIssues,
  ItemIssues,
  problemsBySpecies,
  problemsInField,
  ProblemsFilter,
  ProblemText,
  rowsToShow,
  unmarkedProblems,
} from "./IssueIndicators";
import {
  OtherPropertiesModal,
  JsonValue,
} from "../modals/OtherPropertiesModal";
import { ReactionTypeInfo } from "./ReactionTypeInfo";
import { useUserPreferences } from "../UserPreferencesContext";
import {
  fromDisplayValue,
  parameterOrder,
  rateUnitParameters,
  RateUnits,
  RateUnitsByType,
  rateUnitsFor,
  roundDisplayValue,
  toDisplayValue,
} from "../../helpers/rateUnits";
import { GenericRateUnit, UnitText } from "../RateUnitText";
import {
  ActivationParameter,
  activationValues,
  isActivationParameter,
  otherActivationText,
  showsAttribute,
  withActivationValue,
} from "../../helpers/activationEnergy";
import { otherPropertiesColumn } from "../OtherPropertiesField";

/**
 * Gives a column width that shows the whole name and unit of a parameter
 * header: about 7 px for each character of the longer line, plus space for
 * the padding and the sort and menu icons.
 */
const headerMinWidth = (name: string, unit: string) =>
  Math.max(100, Math.max(name.length, unit.length) * 7 + 64);

// Shows a parameter value with 6 significant digits. The edit field shows the
// full value.
const formatParameter = (value: number | null) =>
  value === null || value === undefined
    ? ""
    : Number(value.toPrecision(6)).toString();

/**
 * Gives one editable column for each parameter of a reaction type. A
 * parameter with a concentration unit shows its value in the display units of
 * the user. The reaction keeps the SI value. The column of Ea or C shows the
 * one that the user enters, and the other one in parentheses. A reaction
 * stores only the entered one.
 */
function parameterColumns(
  type: ReactionTypeName,
  rateUnits: RateUnits,
  activationParameter: ActivationParameter,
  editable: boolean,
): Array<GridColDef<Reaction>> {
  const offsets: Record<string, number> | undefined = (
    rateUnitParameters as Partial<
      Record<ReactionTypeName, Record<string, number>>
    >
  )[type];

  return Object.entries(reactionAttributeOptions[type])
    .filter(([key]) => showsAttribute(key, activationParameter))
    .map(([key, attribute]): GridColDef<Reaction> => {
      const activation = isActivationParameter(key) ? key : undefined;
      const name = attribute.name || key;
      const offset = offsets?.[key];
      // The plain text of the unit, for the column width.
      const unitText =
        offset !== undefined
          ? `(${rateUnits === "Molecule" ? "cm3 molecule-1" : "m3 mol-1"})n-1 s-1`
          : (attribute.units ?? "");
      const unit =
        offset !== undefined ? (
          <GenericRateUnit rateUnits={rateUnits} offset={offset} />
        ) : (
          attribute.units && <UnitText units={attribute.units} />
        );
      // The name is on the first line, and the unit is on a second line in
      // smaller gray text. A narrow column can cut the unit off, so the
      // tooltip shows the full unit.
      const header = (
        <Tooltip
          title={
            unit && (
              <span>
                {name} [{unit}]
              </span>
            )
          }
        >
          <Box
            sx={{ display: "flex", flexDirection: "column", lineHeight: 1.3 }}
          >
            <span>{name}</span>
            {unit && (
              <Typography
                variant="caption"
                color="textSecondary"
                lineHeight={1.3}
                noWrap
              >
                {unit}
              </Typography>
            )}
          </Box>
        </Tooltip>
      );

      if (key === "taylorCoefficients") {
        return {
          field: `parameter-${key}`,
          headerName: name,
          renderHeader: () => header,
          minWidth: 160,
          flex: 1,
          valueGetter: (_, row) => {
            const value = row.attributes[key]?.value;
            return Array.isArray(value) ? value.join(", ") : "";
          },
        };
      }

      const shownValue = (row: Reaction): number | null => {
        const value = activation
          ? activationValues(row.attributes)[activation]
          : row.attributes[key]?.value;
        if (typeof value !== "number") {
          return null;
        }
        const order = parameterOrder(type, key, row.reactants);
        return roundDisplayValue(toDisplayValue(value, rateUnits, order));
      };

      return {
        field: `parameter-${key}`,
        headerName: name,
        renderHeader: () => header,
        type: "number",
        editable,
        // Room for the other value of Ea or C in parentheses
        minWidth: headerMinWidth(name, unitText) + (activation ? 80 : 0),
        flex: 1,
        valueGetter: (_, row) => shownValue(row),
        valueFormatter: (value: number | null) => formatParameter(value),
        renderCell:
          activation &&
          ((params: GridRenderCellParams<Reaction, number | null>) => {
            const other = otherActivationText(
              params.row.attributes,
              activation,
            );
            return (
              <span>
                {params.formattedValue}
                {other && (
                  <Typography
                    component="span"
                    variant="body2"
                    color="textSecondary"
                    sx={{ marginLeft: 0.5 }}
                  >
                    ({other})
                  </Typography>
                )}
              </span>
            );
          }),
        valueSetter: (value: number | null, row) => {
          // An edit that does not change the shown value keeps the exact
          // stored value.
          if (value === shownValue(row)) {
            return row;
          }
          const valid = value !== null && Number.isFinite(value);
          if (activation) {
            // A reaction stores only one of Ea and C.
            const attributes = withActivationValue(
              row.attributes,
              activation,
              valid ? value : null,
            );
            return { ...row, attributes };
          }
          const attributes = { ...row.attributes };
          if (!valid) {
            delete attributes[key];
          } else {
            const order = parameterOrder(type, key, row.reactants);
            attributes[key] = {
              ...attribute,
              ...row.attributes[key],
              value: fromDisplayValue(value, rateUnits, order),
            };
          }
          return { ...row, attributes };
        },
      };
    });
}

/**
 * Gives a short list of the parameters of a reaction, for example
 * "A = 1.2e-11, C = -250". Values with a concentration unit are in the display
 * units of the user.
 */
function parameterSummary(
  reaction: Reaction,
  rateUnits: RateUnitsByType,
  activation: ActivationParameter,
): string {
  const units = rateUnitsFor(rateUnits, reaction.type);
  return Object.entries(reactionAttributeOptions[reaction.type] ?? {})
    .filter(([key]) => showsAttribute(key, activation))
    .flatMap(([key, attribute]) => {
      const value = isActivationParameter(key)
        ? activationValues(reaction.attributes)[key]
        : reaction.attributes[key]?.value;
      const name = attribute.name || key;
      if (Array.isArray(value)) {
        return value.length > 0 ? [`${name} = [${value.join(", ")}]`] : [];
      }
      if (typeof value !== "number") {
        return [];
      }
      const order = parameterOrder(reaction.type, key, reaction.reactants);
      const shown = toDisplayValue(value, units, order);
      return [`${name} = ${Number(shown.toPrecision(4))}`];
    })
    .join(", ");
}

type TypeOption = {
  type: ReactionTypeName;
  label: string;
  count: number;
};

/**
 * A toolbar button that shows the rate constant formula, the parameter
 * units, and the docs of the reaction type in a popover.
 */
const RateConstantButton = ({ info }: { info: ReactNode }) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  return (
    <>
      <Button
        size="small"
        startIcon={<FunctionsIcon />}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchorEl)}
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        Rate constant
      </Button>
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        {info}
      </Popover>
    </>
  );
};

type TypeFilterProps = {
  options: Array<TypeOption>;
  selectedTypes: Array<ReactionTypeName>;
  onSelect: (types: Array<ReactionTypeName>) => void;
};

/**
 * A combo box that shows only the reactions of the selected types. With no
 * type selected, the table shows all types.
 */
const TypeFilter = ({ options, selectedTypes, onSelect }: TypeFilterProps) => (
  <Autocomplete
    multiple
    size="small"
    // After two types, the field shows "+N", so that it keeps its width.
    limitTags={2}
    disableCloseOnSelect
    sx={{
      width: "18em",
      // The clear button is always visible when a type is selected.
      "& .MuiAutocomplete-clearIndicator": { visibility: "visible" },
    }}
    value={options.filter((option) => selectedTypes.includes(option.type))}
    clearText="Clear type"
    options={options}
    isOptionEqualToValue={(option, value) => option.type === value.type}
    getOptionLabel={(option) => option.label}
    renderOption={({ key, ...props }, option) => (
      <Box component="li" key={key} {...props}>
        <Box sx={{ flexGrow: 1 }}>{option.label}</Box>
        <Typography
          variant="body2"
          color="textSecondary"
          sx={{ marginLeft: 3 }}
        >
          {option.count}
        </Typography>
      </Box>
    )}
    renderInput={(params) => (
      <TextField
        {...params}
        label="Type"
        placeholder={selectedTypes.length === 0 ? "All types" : undefined}
      />
    )}
    onChange={(_, value) => onSelect(value.map((option) => option.type))}
  />
);

// The types without rate parameters that identify a reaction. The host
// model finds their rates by the reaction name, so the table shows the name.
const typesThatShowName: Array<ReactionTypeName> = [
  "EMISSION",
  "FIRST_ORDER_LOSS",
  "PHOTOLYSIS",
  "USER_DEFINED",
];

// Tells if the name column shows by default. With more than one visible type,
// the rows can include a type that shows the name, so the name shows.
const showsName = (visibleType: ReactionTypeName | null) =>
  visibleType === null || typesThatShowName.includes(visibleType);

export type ReactionsTableProps = {
  /** The reactions that the table shows. */
  reactions: Array<Reaction>;
  /** The species of the family, for the equations of the reactions. */
  species: Array<Species>;
  /** The phases of the family, for the giving the gas phase. */
  phases: Phase[];
  /** Gives the buttons of the Row Actions column for the row with this ID. */
  /**
   * Gives the buttons of the Row Actions column for the row with this ID.
   * Without it, the table has no Row Actions column.
   */
  getRowActions?: (id: UUID) => Array<ReactElement>;
  /** Saves a cell edit. Without it, the cells are read-only. */
  onRowUpdate?: (reaction: Reaction) => void;
  /** Shows the add button of the toolbar, and calls this when it is clicked. */
  onAdd?: () => void;
  /** Shows the import button of the toolbar, and calls this when it is clicked. */
  onImport?: () => void;
  /** Shows the import button of the toolbar, and calls this when it is clicked. */
  onExport?: () => void;
  /**
   * Opens the editor of the reaction with this ID when a cell that is not
   * editable is double-clicked. Without it, a double-click there does nothing.
   */
  onEdit?: (id: UUID) => void;
  /** The problems of the reactions. The table marks the reactions that have one. */
  issues?: ItemIssues;
  /**
   * Gives the actions on the selected reactions, for example to set their gas
   * phase. With it, the table shows a checkbox on each row.
   */
  selectionActions?: SelectionActions;
  /**
   * The reaction groups of the family. With them, the table shows a Group
   * column with the group of each reaction.
   */
  reactionGroups?: Array<ReactionGroup>;
  /**
   * The mechanisms of the family. With them, the table shows a "Mechanisms"
   * column with the number of mechanisms that have each reaction.
   */
  mechanisms?: Array<Mechanism>;
};

/**
 * The table of reactions. The reaction editor and the mechanism editor share
 * it, and they differ in the row actions, the add button, and the editing.
 */
export const ReactionsTable = ({
  reactions,
  species,
  phases,
  getRowActions,
  onRowUpdate,
  onAdd,
  onImport,
  onExport,
  onEdit,
  issues,
  selectionActions,
  reactionGroups,
  mechanisms,
}: ReactionsTableProps) => {
  const { theme } = useCustomTheme();
  // The reaction types that the Type field selects. None means all types.
  const [typeFilter, setTypeFilter] = useState<Array<ReactionTypeName>>([]);
  // Shows only the reactions with problems.
  const [onlyProblems, setOnlyProblems] = useState<boolean>(false);
  const { preferences } = useUserPreferences();
  const { activationParameter } = preferences;
  const apiRef = useGridApiRef();
  // The reaction that the user clicked in the table.
  const [selectedRowId, setSelectedRowId] = useState<UUID | null>(null);
  // The reactions that the checkboxes select.
  const { checkboxSelection, selection, setSelection, toolbarActions } =
    useRowSelection(selectionActions);
  const visibleRows = useVisibleRows<Reaction>(apiRef);
  // The reaction type of all rows that the search leaves, or null if the rows
  // have more than one type.
  const visibleTypes = new Set(visibleRows.map((reaction) => reaction.type));
  const visibleType: ReactionTypeName | null =
    visibleTypes.size === 1 ? [...visibleTypes][0] : null;

  // The columns that the table shows. The Columns button can change them.
  // The description is hidden by default, and the name follows the type.
  const [columnVisibility, setColumnVisibility] =
    useState<GridColumnVisibilityModel>({
      description: false,
      name: showsName(visibleType),
    });
  // A change of the visible type gives the name its default for that type.
  useEffect(() => {
    setColumnVisibility((current) => ({
      ...current,
      name: showsName(visibleType),
    }));
  }, [visibleType]);

  // Without a way to save an edit, the cells are read-only.
  const editable = onRowUpdate !== undefined;

  // The reaction whose other properties the modal edits.
  const [otherPropertiesId, setOtherPropertiesId] = useState<UUID | null>(null);
  const otherPropertiesReaction = reactions.find(
    (element) => element.id === otherPropertiesId,
  );

  const reactionsColumns = useMemo<Array<GridColDef<Reaction>>>(
    () => [
      ...(getRowActions
        ? [
            {
              field: "Row Actions",
              type: "actions" as const,
              // The column holds one menu button, so it needs no title and
              // little space. The Columns panel shows its name.
              headerName: "Actions",
              renderHeader: () => null,
              width: 56,
              headerClassName: "roleDataHeader",
              cellClassName: "actions",
              getActions: ({ id }: { id: GridRowId }) =>
                getRowActions(id as UUID),
            },
          ]
        : []),
      {
        field: "id",
        headerName: "Equation",
        flex: 1,
        // The parameter columns of a type can be many. These minimum widths
        // keep the first columns readable, and the grid scrolls to the side.
        minWidth: 220,
        // The search compares the species, so spaces and the species order do
        // not matter. See equationMatchesSearch.
        getApplyQuickFilterFn: (search: string) => (_: string, row: Reaction) =>
          equationMatchesSearch(search, row, species),
        // The row is the reaction. A search of the reaction list for each
        // row is slow in a large family.
        valueGetter: (_id: string, row: Reaction) =>
          reactionToString(row, species),
        renderCell: (params: GridRenderCellParams<Reaction>) => {
          const reaction = params.row;
          const rowIssues = issues?.get(reaction.id);
          const equation = (
            <EquationText
              reaction={reaction}
              species={species}
              problems={problemsBySpecies(rowIssues)}
            />
          );
          // The equation marks its species, and the Gas Phase cell marks the
          // gas phase. Without a gas phase, that cell also marks the problems
          // about the whole reaction. The equation shows the other problems.
          const shown = new Set<string>(
            [...reactionReactants(reaction), ...reaction.products].map(
              (entry) => entry.speciesId,
            ),
          );
          const problems = unmarkedProblems(
            rowIssues,
            (issue) =>
              issue.target?.field === "gas phase" ||
              (issue.target?.speciesId !== undefined &&
                shown.has(issue.target.speciesId)) ||
              (!reaction.gasPhaseId && !issue.target?.field),
          );
          return (
            <Typography variant="body1" noWrap>
              {problems.length > 0 ? (
                <ProblemText title={problems.join(" ")}>{equation}</ProblemText>
              ) : (
                equation
              )}
            </Typography>
          );
        },
      },
      {
        field: "name",
        headerName: "Name",
        type: "string",
        editable,
        flex: 1,
        minWidth: 140,
        renderCell: (params: GridRenderCellParams<Reaction>) => (
          <Typography
            variant="body1"
            sx={{
              color: params.value
                ? theme.palette.text.primary
                : theme.palette.text.disabled,
            }}
            noWrap
          >
            {params.value || "<Empty>"}
          </Typography>
        ),
      },
      {
        field: "description",
        headerName: "Description",
        type: "string",
        editable,
        flex: 1,
        minWidth: 160,
        renderCell: (params: GridRenderCellParams<Reaction>) => (
          <Typography
            variant="body1"
            sx={{
              color: params.value
                ? theme.palette.text.primary
                : theme.palette.text.disabled,
            }}
            noWrap
          >
            {params.value || "<Empty>"}
          </Typography>
        ),
      },
      {
        field: "type",
        headerName: "Reaction Type",
        flex: 1,
        // The search uses the readable name, for example "Troe (Fall-Off)".
        getApplyQuickFilterFn: (search: string) => (value: ReactionTypeName) =>
          reactionTypeToString(value)
            .toLowerCase()
            .includes(search.toLowerCase()),
        renderCell: (params: GridRenderCellParams<Reaction>) => (
          <Typography
            variant="body1"
            sx={{
              color: params.value
                ? theme.palette.text.primary
                : theme.palette.text.disabled,
            }}
            noWrap
          >
            {reactionTypeToString(params.value as ReactionTypeName)}
          </Typography>
        ),
      },
      {
        field: "gasPhaseId",
        headerName: "Gas Phase",
        flex: 0.75,
        valueGetter: (_value, row: Reaction) =>
          phases.find((phase: Phase) => phase.id === row.gasPhaseId)?.name ??
          "",
        renderCell: (params: GridRenderCellParams<Reaction>) => {
          const rowIssues = issues?.get(params.row.id);
          // A reaction without a gas phase gives a problem about the whole
          // reaction, because the key is missing. The empty cell shows it.
          const problems = params.row.gasPhaseId
            ? problemsInField(rowIssues, "gas phase")
            : (rowIssues ?? [])
                .filter((issue) => !issue.target?.field)
                .map((issue) => issue.message);
          return (
            <Typography
              variant="body1"
              sx={{
                color: params.value
                  ? theme.palette.text.primary
                  : theme.palette.text.disabled,
              }}
              noWrap
            >
              {problems.length > 0 ? (
                <ProblemText title={problems.join(" ")}>
                  {params.value || "<None>"}
                </ProblemText>
              ) : (
                params.value || "<None>"
              )}
            </Typography>
          );
        },
      },
    ],
    [editable, getRowActions, issues, phases, reactions, species, theme],
  );

  const typeCounts = useMemo(() => {
    const counts = new Map<ReactionTypeName, number>();
    for (const reaction of reactions) {
      counts.set(reaction.type, (counts.get(reaction.type) ?? 0) + 1);
    }
    return counts;
  }, [reactions]);
  // A type with no reactions left goes away from the list, so its filter
  // does too.
  const activeTypes = useMemo(
    () => typeFilter.filter((type) => typeCounts.has(type)),
    [typeCounts, typeFilter],
  );
  const typeOptions = useMemo<Array<TypeOption>>(
    () =>
      [...typeCounts.entries()]
        .map(([type, count]) => ({
          type,
          label: reactionTypeToString(type),
          count,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [typeCounts],
  );
  const problemCount = countRowsWithIssues(reactions, issues);
  const rows = useMemo(
    () =>
      rowsToShow(
        activeTypes.length > 0
          ? reactions.filter((reaction) => activeTypes.includes(reaction.type))
          : reactions,
        issues,
        onlyProblems && problemCount > 0,
      ),
    [activeTypes, issues, onlyProblems, problemCount, reactions],
  );

  // When all visible rows have one type, the table shows the parameters of
  // that type in their own columns. Otherwise, it shows a short summary.
  const typeColumns = useMemo<Array<GridColDef>>(
    () =>
      visibleType
        ? [
            ...reactionsColumns.filter((column) => column.field !== "type"),
            ...(parameterColumns(
              visibleType,
              rateUnitsFor(preferences.rateUnits, visibleType),
              activationParameter,
              editable,
            ) as Array<GridColDef>),
          ]
        : [
            ...reactionsColumns,
            {
              field: "parameters",
              headerName: "Parameters",
              flex: 1.5,
              sortable: false,
              valueGetter: (_, row: Reaction) =>
                parameterSummary(
                  row,
                  preferences.rateUnits,
                  activationParameter,
                ),
              renderCell: (params: GridRenderCellParams<Reaction>) => (
                <Typography variant="body2" color="textSecondary" noWrap>
                  {params.value}
                </Typography>
              ),
            },
          ],
    [
      activationParameter,
      editable,
      preferences.rateUnits,
      reactionsColumns,
      visibleType,
    ],
  );

  // The Group column comes before the Other Properties column, which is the
  // last column for every reaction type.
  const columns = useMemo<Array<GridColDef>>(() => {
    const groupColumn: Array<GridColDef<Reaction>> = reactionGroups
      ? [
          {
            field: "reactionGroupId",
            headerName: "Group",
            flex: 0.75,
            minWidth: 110,
            valueGetter: (_value, row) =>
              reactionGroups.find((group) => group.id === row.reactionGroupId)
                ?.name ?? "",
            renderCell: (params: GridRenderCellParams<Reaction>) => (
              <Typography
                variant="body1"
                noWrap
                sx={{
                  color: params.value
                    ? theme.palette.text.primary
                    : theme.palette.text.disabled,
                }}
              >
                {params.value || "<None>"}
              </Typography>
            ),
          },
        ]
      : [];
    // The number of mechanisms that have each reaction.
    const mechanismCount = new Map<string, number>();
    for (const mechanism of mechanisms ?? []) {
      for (const id of mechanism.reactionIds) {
        mechanismCount.set(id, (mechanismCount.get(id) ?? 0) + 1);
      }
    }
    const mechanismColumn: Array<GridColDef<Reaction>> = mechanisms
      ? [
          {
            field: "mechanismCount",
            headerName: "Mechanisms",
            type: "number",
            width: 120,
            sortable: true,
            valueGetter: (_value, row) => mechanismCount.get(row.id) ?? 0,
          },
        ]
      : [];
    return [
      ...typeColumns,
      ...(groupColumn as Array<GridColDef>),
      ...(mechanismColumn as Array<GridColDef>),
      otherPropertiesColumn<Reaction>(),
    ];
  }, [typeColumns, reactionGroups, mechanisms, theme]);

  return (
    <>
      <DataGrid
        apiRef={apiRef}
        checkboxSelection={checkboxSelection}
        rowSelectionModel={selection}
        onRowSelectionModelChange={(model) => {
          setSelection(model);
          // The information about the rate constant uses one selected reaction.
          setSelectedRowId(
            model.length === 1
              ? ((model[0] as UUID | undefined) ?? null)
              : null,
          );
        }}
        // The search and the Type menu replace the filter panel. The free
        // DataGrid allows only one filter condition at a time.
        disableColumnFilter
        // A parameter column has a second line for its unit.
        columnHeaderHeight={visibleType ? 72 : 56}
        initialState={{
          density: "compact",
          filter: {
            filterModel: {
              items: [],
              quickFilterExcludeHiddenColumns: false,
            },
          },
          pagination: { paginationModel: { pageSize: 20 } },
        }}
        columnVisibilityModel={columnVisibility}
        onColumnVisibilityModelChange={setColumnVisibility}
        rows={rows}
        columns={columns}
        // A double-click opens the reaction editor. An editable cell, for
        // example the name or a parameter, keeps its in-cell edit.
        onCellDoubleClick={(params) => {
          // The other properties have their own modal. It only shows them when
          // the table is read-only.
          if (params.field === "otherProperties") {
            setOtherPropertiesId(params.id as UUID);
            return;
          }
          if (params.isEditable || params.colDef.type === "actions") {
            return;
          }
          onEdit?.(params.id as UUID);
        }}
        processRowUpdate={(updatedRow: Reaction) => {
          onRowUpdate?.(updatedRow);
          return updatedRow;
        }}
        pageSizeOptions={[5, 10, 20, 100]}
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
        slots={{ toolbar: DataViewToolbar, footer: DataViewFooter }}
        slotProps={{
          footer: { totalCount: reactions.length },
          toolbar: {
            addLabel: "Add Reaction",
            addTooltip: "Add reaction to family",
            addTestId: "add-reaction-button",
            onAdd,
            importLabel: "Import",
            importTooltip: "Import reactions from a CSV file",
            importTestId: "import-reaction-button",
            onImport,
            exportLabel: "Export",
            exportTooltip: "Export the reactions to a CSV file",
            exportTestId: "export-reaction-button",
            onExport,
            searchPlaceholder: "Search reactions",
            filters: (
              <>
                <TypeFilter
                  options={typeOptions}
                  selectedTypes={activeTypes}
                  onSelect={setTypeFilter}
                />
                <ProblemsFilter
                  count={problemCount}
                  selected={onlyProblems}
                  onChange={setOnlyProblems}
                />
              </>
            ),
            selectionActions: toolbarActions,
            actions: visibleType && (
              <RateConstantButton
                info={
                  <ReactionTypeInfo
                    type={visibleType}
                    rateUnits={rateUnitsFor(preferences.rateUnits, visibleType)}
                    activationParameter={activationParameter}
                    reaction={reactions.find(
                      (reaction) =>
                        reaction.id === selectedRowId &&
                        reaction.type === visibleType,
                    )}
                    species={species}
                  />
                }
              />
            ),
          },
        }}
      />
      <OtherPropertiesModal
        open={otherPropertiesReaction !== undefined}
        properties={otherPropertiesReaction?.otherProperties}
        readOnly={!editable}
        item={
          otherPropertiesReaction?.type === "PHOTOLYSIS"
            ? "photolysis"
            : "reaction"
        }
        onClose={() => setOtherPropertiesId(null)}
        onSubmit={(otherProperties: Record<string, JsonValue>) => {
          if (otherPropertiesReaction) {
            onRowUpdate?.({ ...otherPropertiesReaction, otherProperties });
          }
        }}
      />
    </>
  );
};
