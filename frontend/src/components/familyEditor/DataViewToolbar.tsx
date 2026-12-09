import { ReactNode, useEffect, useState } from "react";
import {
  Box,
  Button,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { DownloadTrayIcon, UploadTrayIcon } from "../icons/TrayIcons";
import {
  gridFilteredSortedRowEntriesSelector,
  gridFilteredTopLevelRowCountSelector,
  GridFooterContainer,
  GridPagination,
  selectedGridRowsCountSelector,
  GridToolbarColumnsButton,
  GridToolbarContainer,
  GridToolbarDensitySelector,
  FooterPropsOverrides,
  GridToolbarProps,
  GridRowSelectionModel,
  GridToolbarQuickFilter,
  GridValidRowModel,
  ToolbarPropsOverrides,
  useGridApiContext,
  useGridApiRef,
  useGridSelector,
} from "@mui/x-data-grid";
import { UUID } from "crypto";

declare module "@mui/x-data-grid" {
  interface ToolbarPropsOverrides {
    /** Text of the add button, for example "Add Species" */
    addLabel?: string;
    /** Tooltip of the add button */
    addTooltip?: string;
    /** Test ID of the add button */
    addTestId?: string;
    onAdd?: () => void;
    /** Text of the import button, for example "import species" */
    importLabel?: string;
    /** Tooltip of the import button */
    importTooltip?: string;
    /** Test ID of the import button */
    importTestId?: string;
    onImport?: () => void;
    /**
     * More ways to import. When given, the import button opens a menu with
     * "From a CSV file" (onImport) and these items.
     */
    importOptions?: Array<ImportOption>;
    /** Text of the export button, for example "export species" */
    exportLabel?: string;
    /** Tooltip of the export button */
    exportTooltip?: string;
    /** Test ID of the export button */
    exportTestId?: string;
    onExport?: () => void;
    /** Placeholder of the search field */
    searchPlaceholder?: string;
    /** More filters after the search field */
    filters?: ReactNode;
    /** More buttons before the Columns button */
    actions?: ReactNode;
    /**
     * The actions on the selected rows. They show after the filters at all
     * times, so that the toolbar does not change its height when the
     * selection changes.
     */
    selectionActions?: ReactNode;
    /** Hides the Columns button, for a table with only one column. */
    hideColumnsButton?: boolean;
  }

  interface FooterPropsOverrides {
    /**
     * The number of rows before the search and the filters. Some filters
     * remove rows before the grid gets them, so the grid cannot count them.
     */
    totalCount?: number;
  }
}

/** One more way to import, in the menu of the import button. */
export type ImportOption = {
  label: string;
  onClick: () => void;
  testId?: string;
};

type ImportButtonProps = {
  label?: string;
  tooltip?: string;
  testId?: string;
  onImport: () => void;
  options?: Array<ImportOption>;
};

/**
 * The import button. Without options, it calls onImport. With options, it
 * opens a menu, so that the toolbar has one import button.
 */
const ImportButton = ({
  label,
  tooltip,
  testId,
  onImport,
  options,
}: ImportButtonProps) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  const hasMenu = options !== undefined && options.length > 0;

  return (
    <>
      <Tooltip title={tooltip ?? label ?? ""}>
        <IconButton
          aria-label={label}
          aria-haspopup={hasMenu ? "menu" : undefined}
          data-testid={testId}
          onClick={(event) =>
            hasMenu ? setAnchor(event.currentTarget) : onImport()
          }
          color="primary"
          size="small"
        >
          <UploadTrayIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      {hasMenu && (
        <Menu anchorEl={anchor} open={anchor !== null} onClose={close}>
          <MenuItem
            data-testid={testId && `${testId}-csv`}
            onClick={() => {
              close();
              onImport();
            }}
          >
            From a CSV file
          </MenuItem>
          {options.map((option) => (
            <MenuItem
              key={option.label}
              data-testid={option.testId}
              onClick={() => {
                close();
                option.onClick();
              }}
            >
              {option.label}
            </MenuItem>
          ))}
        </Menu>
      )}
    </>
  );
};

/**
 * Splits a search into words, and each word must match a column. A search
 * with "+" or an arrow is an equation, for example "NO2 + OH -> HNO3". It
 * stays one piece, so that the equation column can compare both sides.
 */
const parseSearch = (search: string) =>
  /[+→]|->|=/.test(search)
    ? [search.trim()]
    : search.split(" ").filter((word) => word !== "");

/**
 * The controls of a family editor table: the search and the filters at the
 * left, then the view controls and the add button at the right. Use it as
 * the toolbar slot of a DataGrid and give it its props with
 * slotProps.toolbar, so that the grid does not mount it again on each render.
 */
export const DataViewToolbar = ({
  addLabel,
  addTooltip,
  addTestId,
  onAdd,
  importLabel,
  importTooltip,
  importTestId,
  onImport,
  importOptions,
  exportLabel,
  exportTooltip,
  exportTestId,
  onExport,
  searchPlaceholder,
  filters,
  actions,
  selectionActions,
  hideColumnsButton,
  quickFilterProps,
}: GridToolbarProps & ToolbarPropsOverrides) => (
  <GridToolbarContainer
    sx={{ flexWrap: "wrap", alignItems: "center", gap: 1.5, padding: 1 }}
  >
    <GridToolbarQuickFilter
      variant="outlined"
      size="small"
      placeholder={searchPlaceholder ?? "Search"}
      debounceMs={300}
      quickFilterParser={parseSearch}
      sx={{ width: "16em", paddingBottom: 0 }}
      {...quickFilterProps}
    />
    {filters}
    {selectionActions}
    <Box sx={{ flexGrow: 1 }} />
    {actions}
    {!hideColumnsButton && <GridToolbarColumnsButton />}
    <GridToolbarDensitySelector
      slotProps={{ tooltip: { title: "Change density" } }}
    />
    {onAdd && (
      <>
        <Divider orientation="vertical" flexItem />
        <Tooltip title={addTooltip ?? ""}>
          <Button
            aria-label={addLabel}
            data-testid={addTestId}
            onClick={onAdd}
            color="primary"
          >
            <AddIcon />
            <Typography variant="caption">{addLabel}</Typography>
          </Button>
        </Tooltip>
      </>
    )}
    {/* Icon buttons, so that the toolbar stays on one line */}
    {onImport && (
      <ImportButton
        label={importLabel}
        tooltip={importTooltip}
        testId={importTestId}
        onImport={onImport}
        options={importOptions}
      />
    )}
    {onExport && (
      <Tooltip title={exportTooltip ?? exportLabel ?? ""}>
        <IconButton
          aria-label={exportLabel}
          data-testid={exportTestId}
          onClick={onExport}
          color="primary"
          size="small"
        >
          <DownloadTrayIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    )}
  </GridToolbarContainer>
);

/**
 * The footer of a family editor table. It shows the counts at the left and
 * the pagination at the right. The counts are the rows that the search and
 * the filters leave, and the selected rows. Use it as the footer slot of a
 * DataGrid.
 */
export const DataViewFooter = ({ totalCount }: FooterPropsOverrides) => {
  const apiRef = useGridApiContext();
  const visibleCount = useGridSelector(
    apiRef,
    gridFilteredTopLevelRowCountSelector,
  );
  const selectedCount = useGridSelector(apiRef, selectedGridRowsCountSelector);

  const counts: Array<string> = [];
  if (totalCount !== undefined && visibleCount < totalCount) {
    counts.push(`Showing ${visibleCount} of ${totalCount}`);
  }
  if (selectedCount > 0) {
    counts.push(`${selectedCount} selected`);
  }

  return (
    <GridFooterContainer>
      <Typography
        variant="body2"
        color="textSecondary"
        data-testid="data-view-counts"
        sx={{ paddingX: 2 }}
      >
        {counts.join(" · ")}
      </Typography>
      <GridPagination />
    </GridFooterContainer>
  );
};

/**
 * Gives the rows that the search of a grid leaves, in the order of the grid.
 */
export function useVisibleRows<Row extends GridValidRowModel>(
  apiRef: ReturnType<typeof useGridApiRef>,
): Array<Row> {
  const [visibleRows, setVisibleRows] = useState<Array<Row>>([]);

  useEffect(() => {
    const update = () => {
      const rows = gridFilteredSortedRowEntriesSelector(apiRef).map(
        (entry) => entry.model as Row,
      );
      // Keep the same array when the rows did not change. A new array
      // renders the table again, and the grid then sorts again, so a new
      // array on each event never stops.
      setVisibleRows((previous) =>
        previous.length === rows.length &&
        previous.every((row, index) => row === rows[index])
          ? previous
          : rows,
      );
    };
    update();
    // The grid filters the rows and then sorts them. A change of the rows
    // gives a new sorted list only after the sort, so both events update.
    const unsubscribers = [
      apiRef.current.subscribeEvent("filteredRowsSet", update),
      apiRef.current.subscribeEvent("sortedRowsSet", update),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [apiRef]);

  return visibleRows;
}

/**
 * Gives the actions on the selected rows of a table. Call `clearSelection`
 * after an action that changes the rows.
 */
export type SelectionActions = (
  ids: Array<UUID>,
  clearSelection: () => void,
) => ReactNode;

/**
 * Keeps the rows that the checkboxes of a table select. Give `checkboxSelection`
 * and the selection to the grid, and `toolbarActions` to the toolbar. The
 * toolbar shows the actions at all times. Each action must disable itself
 * when the selection does not suit it. The footer shows the count.
 * @param actions The actions on the selected rows. Without them, the table
 *   has no checkboxes.
 */
export function useRowSelection(actions?: SelectionActions) {
  const [selection, setSelection] = useState<GridRowSelectionModel>([]);
  const toolbarActions = actions?.(selection as Array<UUID>, () =>
    setSelection([]),
  );
  return {
    checkboxSelection: actions !== undefined,
    selection,
    setSelection,
    toolbarActions,
  };
}
