import {
  Alert,
  Box,
  Button,
  IconButton,
  InputAdornment,
  MenuItem,
  Modal,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ClearIcon from "@mui/icons-material/Clear";
import DeleteIcon from "@mui/icons-material/Delete";
import SearchIcon from "@mui/icons-material/Search";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { ChangeEvent, useCallback, useMemo, useRef, useState } from "react";
import { modalStyle } from "./modalStyle";
import {
  isModelTab,
  ModelTab,
  modelTabLabels,
  modelTabsFor,
  ModelTabView,
  OtherPropertiesItem,
} from "./otherProperties/ModelTabs";

/** Any value that JSON can hold, including nested objects and arrays. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/** Other properties as stored: the keys have no "__" prefix. */
export type OtherProperties = Record<string, JsonValue>;

export type OtherPropertiesModalProps = {
  open: boolean;
  onClose: () => void;
  /** The properties to show, with their keys as stored (no "__" prefix). */
  properties?: Record<string, unknown>;
  /**
   * Gets all of the properties when the user saves, so it replaces the old
   * set. The keys have no "__" prefix: the modal shows it, and the export
   * adds it.
   */
  onSubmit: (properties: OtherProperties) => void;
  /** Only shows the properties: there is no editing, Import or Save. */
  readOnly?: boolean;
  /**
   * The tabs to show, in order. The first one shows when the modal opens.
   * Without it, an editable modal has the Key/Value and Edit JSON tabs, and a
   * read-only modal has the Key/Value and View JSON tabs. A read-only modal
   * never has the Edit JSON tab, and one tab shows without the tab bar.
   */
  tabs?: Array<OtherPropertiesTab>;
  /**
   * The kind of item that has the properties. It adds a tab for each model
   * that the item can have values for, such as CAM-chem, in front of the
   * other tabs. The first model tab shows when the modal opens.
   */
  item?: OtherPropertiesItem;
};

/**
 * A tab of the modal: the Key/Value rows, the editable JSON, or the read-only
 * JSON.
 */
export type OtherPropertiesTab = "kv" | "edit" | "view";

// The tabs of a modal that is not given its own `tabs`, in order. The first
// one shows when the modal opens. Change these lists to change the tabs of
// every such modal at once.
const editableTabs: Array<OtherPropertiesTab> = ["kv", "edit"];
const readOnlyTabs: Array<OtherPropertiesTab> = ["kv", "view"];

const tabLabels: Record<OtherPropertiesTab, string> = {
  kv: "Key/Value",
  edit: "Edit JSON",
  view: "View JSON",
};

type ValueType = "string" | "number" | "boolean" | "null" | "json";

const valueTypes: Array<{ type: ValueType; label: string }> = [
  { type: "string", label: "String" },
  { type: "number", label: "Number" },
  { type: "boolean", label: "Boolean" },
  { type: "null", label: "Null" },
  { type: "json", label: "Object / Array" },
];

type Row = {
  /** Stays the same while the user edits the key, so React keeps the row. */
  id: number;
  key: string;
  type: ValueType;
  /** The text of the value field. A boolean is "true" or "false". */
  valueText: string;
};

type RowCheck = {
  keyError?: string;
  valueError?: string;
  /** The value to save. It is set only when the value is valid. */
  value?: JsonValue;
};

type ParsedProperties = { properties: OtherProperties } | { error: string };

const PREFIX = "__";
const EMPTY_KEY = "Enter a key";
const DUPLICATE_KEY = "Key is used twice";

// A plain decimal number with an optional exponent, such as 1e-12.
const NUMBER_PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

const typeLabel = (type: ValueType) =>
  valueTypes.find((option) => option.type === type)?.label ?? type;

/**
 * Gives the tabs to show: each one once, no Edit JSON in a read-only modal,
 * and the default tabs when none are left.
 */
const shownTabsFor = (
  tabs: Array<OtherPropertiesTab> | undefined,
  readOnly: boolean,
): Array<OtherPropertiesTab> => {
  const fallback = readOnly ? readOnlyTabs : editableTabs;
  const allowed = (list: Array<OtherPropertiesTab>) =>
    list.filter(
      (name, index) =>
        list.indexOf(name) === index && !(readOnly && name === "edit"),
    );
  const shown = allowed(tabs ?? fallback);
  const result = shown.length > 0 ? shown : allowed(fallback);
  return result.length > 0 ? result : ["view"];
};

const valueSx = { flex: "2 1 14em", minWidth: 0 };
const jsonFieldSx = { fontFamily: "monospace", fontSize: "0.85rem" };

const parseJsonContainer = (text: string): JsonValue | undefined => {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as JsonValue)
      : undefined;
  } catch {
    return undefined;
  }
};

/** Reads one stored property into a row, whatever the type of its value. */
const toRow = (id: number, key: string, value: unknown): Row => {
  if (typeof value === "string") {
    return { id, key, type: "string", valueText: value };
  }
  if (typeof value === "number") {
    return { id, key, type: "number", valueText: String(value) };
  }
  if (typeof value === "boolean") {
    return { id, key, type: "boolean", valueText: String(value) };
  }
  if (value === null || value === undefined) {
    return { id, key, type: "null", valueText: "" };
  }
  if (typeof value === "object") {
    return { id, key, type: "json", valueText: JSON.stringify(value, null, 2) };
  }
  return { id, key, type: "string", valueText: String(value) };
};

/** Changes the type of a row and keeps its text where it still fits. */
const withType = (row: Row, type: ValueType): Row => {
  if (type === row.type) {
    return row;
  }
  const text = row.valueText.trim();
  let valueText = row.valueText;
  if (type === "number") {
    valueText = NUMBER_PATTERN.test(text) ? text : "";
  } else if (type === "boolean") {
    valueText = text === "false" ? "false" : "true";
  } else if (type === "null") {
    valueText = "";
  } else if (type === "json") {
    valueText =
      parseJsonContainer(row.valueText) === undefined ? "{}" : row.valueText;
  }
  return { ...row, type, valueText };
};

const checkValue = (row: Row): Pick<RowCheck, "valueError" | "value"> => {
  switch (row.type) {
    case "string":
      return { value: row.valueText };
    case "number": {
      const text = row.valueText.trim();
      return NUMBER_PATTERN.test(text) && Number.isFinite(Number(text))
        ? { value: Number(text) }
        : { valueError: "Enter a number" };
    }
    case "boolean":
      return { value: row.valueText === "true" };
    case "null":
      return { value: null };
    case "json": {
      const value = parseJsonContainer(row.valueText);
      return value === undefined
        ? { valueError: "Enter a valid JSON object or array" }
        : { value };
    }
  }
};

/**
 * The key of a row as stored. The field already shows the "__", so a "__"
 * that the user types at the start is removed, as the Edit JSON tab does.
 */
const keyOf = (row: Row): string => {
  const key = row.key.trim();
  return key.startsWith(PREFIX) ? key.slice(PREFIX.length).trim() : key;
};

/** Checks the key and the value of every row, by row id. */
const checkRows = (rows: Array<Row>): Map<number, RowCheck> => {
  const uses = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row);
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  return new Map(
    rows.map((row): [number, RowCheck] => {
      const key = keyOf(row);
      const keyError =
        key === ""
          ? EMPTY_KEY
          : (uses.get(key) ?? 0) > 1
            ? DUPLICATE_KEY
            : undefined;
      return [row.id, { keyError, ...checkValue(row) }];
    }),
  );
};

/** Gives the properties of the rows, or nothing when a row has a problem. */
const propertiesOf = (
  rows: Array<Row>,
  checks: Map<number, RowCheck>,
): OtherProperties | undefined => {
  const entries: Array<[string, JsonValue]> = [];
  for (const row of rows) {
    const check = checks.get(row.id);
    if (
      !check ||
      check.keyError ||
      check.valueError ||
      check.value === undefined
    ) {
      return undefined;
    }
    entries.push([keyOf(row), check.value]);
  }
  return Object.fromEntries(entries);
};

/** The query is lowercase, and has no leading "__" that the user typed. */
const matchesSearch = (row: Row, query: string) =>
  row.key.toLowerCase().includes(query) ||
  (row.type === "null" ? "null" : row.valueText).toLowerCase().includes(query);

/**
 * The JSON text of the properties. Each key shows with the "__" that the
 * export adds to it.
 */
const toText = (properties?: Record<string, unknown>): string =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(properties ?? {}).map(([key, value]) => [
        `${PREFIX}${key}`,
        value,
      ]),
    ),
    null,
    2,
  );

/**
 * Reads the JSON text into properties. A key may have the "__" or not, and
 * the properties keep it out. A value can be any JSON, so nested objects and
 * arrays stay as they are. Blank text means no properties.
 */
const parseText = (text: string): ParsedProperties => {
  if (text.trim() === "") {
    return { properties: {} };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      error: `Invalid JSON: ${error instanceof Error ? error.message : text}`,
    };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      error: 'The top level must be a JSON object, for example {"__key": 1}.',
    };
  }
  const entries: Array<[string, JsonValue]> = [];
  const keys = new Set<string>();
  for (const [name, value] of Object.entries(parsed)) {
    const key = name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name;
    if (key.trim() === "") {
      return { error: "A key must not be empty." };
    }
    if (keys.has(key)) {
      return { error: `The key "${key}" is used with and without the __.` };
    }
    keys.add(key);
    entries.push([key, value as JsonValue]);
  }
  return { properties: Object.fromEntries(entries) };
};

type OtherPropertiesEditorProps = Pick<
  OtherPropertiesModalProps,
  "properties" | "onClose" | "onSubmit" | "readOnly" | "tabs" | "item"
>;

type AnyTab = OtherPropertiesTab | ModelTab;

/**
 * The content of the modal. The modal mounts it each time it opens, so the
 * rows and the JSON text always start from the current properties.
 *
 * The Key/Value tab keeps the rows, and the two JSON tabs share the JSON text.
 * Each side is made from the other when the user moves between the Key/Value
 * tab and a JSON tab, and when a file is imported, so the tabs always show the
 * same properties. A side with a problem cannot be turned into the other yet.
 * The model tabs share a draft of the properties in the same way.
 * A read-only modal has nothing to change, so its tabs only show the
 * properties.
 */
const OtherPropertiesEditor = ({
  properties,
  onClose,
  onSubmit,
  readOnly = false,
  tabs,
  item,
}: OtherPropertiesEditorProps) => {
  const modelTabs = modelTabsFor(item);
  const shownTabs: Array<AnyTab> = [
    ...modelTabs,
    ...shownTabsFor(tabs, readOnly),
  ];
  const [rows, setRows] = useState<Array<Row>>(() =>
    Object.entries(properties ?? {}).map(([key, value], id) =>
      toRow(id, key, value),
    ),
  );
  const nextId = useRef(rows.length);
  const [text, setText] = useState<string>(() => toText(properties));
  const [tab, setTab] = useState<AnyTab>(shownTabs[0]);
  // The properties that the model tabs show and change.
  const [draft, setDraft] = useState<OtherProperties>(
    () => JSON.parse(JSON.stringify(properties ?? {})) as OtherProperties,
  );
  // The fields of the model tabs that are not valid, by field.
  const [modelErrors, setModelErrors] = useState<Map<string, string>>(
    () => new Map(),
  );
  const [search, setSearch] = useState("");
  // The row that the user is editing stays in the list even when the search
  // no longer matches it, so that it does not vanish while the user types.
  const [activeId, setActiveId] = useState<number | null>(null);
  // The row that the user just added gets the focus.
  const [newId, setNewId] = useState<number | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  // Each import adds one, so the model tab shows the imported values and
  // not the text that its fields kept.
  const [importCount, setImportCount] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const checks = useMemo(() => checkRows(rows), [rows]);
  const hasErrors = [...checks.values()].some(
    (check) => check.keyError || check.valueError,
  );
  const parsed = useMemo(() => parseText(text), [text]);

  const query = search.trim().toLowerCase().replace(/^__/, "");
  const visibleRows =
    query === ""
      ? rows
      : rows.filter((row) => row.id === activeId || matchesSearch(row, query));

  /** Makes the rows from properties, and ends the search and the focus. */
  const showRows = (shown: OtherProperties) => {
    setRows(
      Object.entries(shown).map(([key, value]) =>
        toRow(nextId.current++, key, value),
      ),
    );
    setSearch("");
    setActiveId(null);
    setNewId(null);
    setAttempted(false);
  };

  // The fields remove their error when they go away, so this stays the same
  // function between renders.
  const setModelError = useCallback(
    (id: string, message: string | undefined) =>
      setModelErrors((current) => {
        if (current.get(id) === message) {
          return current;
        }
        const next = new Map(current);
        if (message === undefined) {
          next.delete(id);
        } else {
          next.set(id, message);
        }
        return next;
      }),
    [],
  );

  /**
   * Gives the properties that the current tab shows, or undefined when the tab
   * has a problem. The tab then shows the problem.
   */
  const currentProperties = (): OtherProperties | undefined => {
    if (tab === "kv") {
      const fromRows = propertiesOf(rows, checks);
      if (!fromRows) {
        setAttempted(true);
      }
      return fromRows;
    }
    if (isModelTab(tab)) {
      return modelErrors.size > 0 ? undefined : draft;
    }
    if ("error" in parsed) {
      // The Edit tab shows what is wrong.
      setTab("edit");
      return undefined;
    }
    return parsed.properties;
  };

  /** Makes a tab show properties. */
  const load = (next: AnyTab, shown: OtherProperties) => {
    if (next === "kv") {
      showRows(shown);
    } else if (isModelTab(next)) {
      setDraft(shown);
      setModelErrors(new Map());
    } else {
      setText(toText(shown));
    }
  };

  const changeTab = (next: AnyTab) => {
    if (next === tab) {
      return;
    }
    // A read-only modal has nothing to change. The two JSON tabs share the
    // text, and the model tabs share the draft.
    const sameSide =
      (isModelTab(tab) && isModelTab(next)) ||
      (tab !== "kv" && !isModelTab(tab) && next !== "kv" && !isModelTab(next));
    if (readOnly) {
      setTab(next);
      return;
    }
    // A field that is not a number would lose its text on another model tab.
    if (isModelTab(tab) && modelErrors.size > 0) {
      return;
    }
    if (sameSide) {
      setTab(next);
      return;
    }
    const current = currentProperties();
    if (!current) {
      return;
    }
    load(next, current);
    setTab(next);
  };

  const updateRow = (id: number, change: (row: Row) => Row) =>
    setRows((current) =>
      current.map((row) => (row.id === id ? change(row) : row)),
    );

  const setValueText = (id: number, valueText: string) =>
    updateRow(id, (row) => ({ ...row, valueText }));

  const changeSearch = (value: string) => {
    setSearch(value);
    setActiveId(null);
    setNewId(null);
  };

  const addRow = () => {
    const id = nextId.current++;
    setRows((current) => [
      ...current,
      { id, key: "", type: "string", valueText: "" },
    ]);
    // A search could hide the new row, so it ends.
    setSearch("");
    setActiveId(id);
    setNewId(id);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Clearing the input lets the user import the same file again.
    event.target.value = "";
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? "");
      const result = content.trim()
        ? parseText(content)
        : { error: "The file is empty." };
      if ("error" in result) {
        setImportError(`${file.name}: ${result.error}`);
        return;
      }
      // All of the tabs show the imported properties.
      setText(toText(result.properties));
      showRows(result.properties);
      setDraft(result.properties);
      setModelErrors(new Map());
      setImportCount((count) => count + 1);
      setImportError(null);
    };
    reader.onerror = () => setImportError(`${file.name} could not be read.`);
    reader.readAsText(file);
  };

  const save = () => {
    const current = currentProperties();
    if (!current) {
      return;
    }
    onSubmit(current);
    onClose();
  };

  const renderValue = (row: Row, error?: string) => {
    switch (row.type) {
      case "boolean":
        return readOnly ? (
          <TextField
            size="small"
            label="Value"
            sx={valueSx}
            value={row.valueText}
            slotProps={{ input: { readOnly: true } }}
          />
        ) : (
          <TextField
            select
            size="small"
            label="Value"
            sx={valueSx}
            value={row.valueText}
            onChange={(event) => setValueText(row.id, event.target.value)}
          >
            <MenuItem value="true">true</MenuItem>
            <MenuItem value="false">false</MenuItem>
          </TextField>
        );
      case "null":
        return (
          <TextField
            size="small"
            label="Value"
            sx={valueSx}
            value="null"
            disabled
          />
        );
      case "json":
        return (
          <TextField
            size="small"
            label="Value"
            sx={valueSx}
            multiline
            minRows={2}
            maxRows={8}
            value={row.valueText}
            error={error !== undefined}
            helperText={error ?? "Object or array"}
            slotProps={{ input: { sx: jsonFieldSx, readOnly } }}
            onChange={(event) => setValueText(row.id, event.target.value)}
          />
        );
      case "number":
        return (
          <TextField
            size="small"
            label="Value"
            sx={valueSx}
            value={row.valueText}
            error={error !== undefined}
            helperText={error}
            slotProps={{
              htmlInput: { inputMode: "decimal" },
              input: { readOnly },
            }}
            onChange={(event) => setValueText(row.id, event.target.value)}
          />
        );
      case "string":
        return (
          <TextField
            size="small"
            label="Value"
            sx={valueSx}
            multiline
            maxRows={4}
            value={row.valueText}
            slotProps={{ input: { readOnly } }}
            onChange={(event) => setValueText(row.id, event.target.value)}
          />
        );
    }
  };

  const keyValueView = (
    <>
      <TextField
        size="small"
        fullWidth
        label="Search"
        placeholder="Filter by key or value"
        value={search}
        onChange={(event) => changeSearch(event.target.value)}
        slotProps={{
          inputLabel: { shrink: true },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
            endAdornment:
              search === "" ? undefined : (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    edge="end"
                    aria-label="Clear Search"
                    onClick={() => changeSearch("")}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
          },
        }}
      />
      <Box>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          <Typography color="textPrimary" variant="subtitle2">
            Properties
          </Typography>
          {!readOnly && (
            <IconButton
              aria-label="Add Other Property"
              color="primary"
              size="small"
              onClick={addRow}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          )}
          {query !== "" && (
            <Typography
              color="textSecondary"
              variant="body2"
              sx={{ marginLeft: "auto" }}
            >
              Showing {visibleRows.length} of {rows.length}
            </Typography>
          )}
        </Box>
        {rows.length === 0 && (
          <Typography color="textSecondary" variant="body2">
            None
          </Typography>
        )}
        {rows.length > 0 && visibleRows.length === 0 && (
          <Typography color="textSecondary" variant="body2">
            No properties match the search
          </Typography>
        )}
        <Box sx={{ maxHeight: "50vh", overflowY: "auto", paddingRight: 0.5 }}>
          {visibleRows.map((row) => {
            const check = checks.get(row.id);
            // An empty key is an error only after the user tries to go on. A
            // read-only modal only shows the properties, so it has no errors.
            const keyError =
              readOnly || (check?.keyError === EMPTY_KEY && !attempted)
                ? undefined
                : check?.keyError;
            return (
              <Box
                key={row.id}
                onFocus={() => setActiveId(row.id)}
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "flex-start",
                  columnGap: 1,
                  rowGap: 1,
                  // Room for the label on the top border of the fields.
                  paddingTop: 1,
                }}
              >
                <TextField
                  size="small"
                  label="Key"
                  value={row.key}
                  autoFocus={row.id === newId}
                  error={keyError !== undefined}
                  helperText={keyError}
                  sx={{ flex: "1 1 10em", minWidth: 0 }}
                  slotProps={{
                    inputLabel: { shrink: true },
                    input: {
                      readOnly,
                      startAdornment: (
                        <InputAdornment position="start">__</InputAdornment>
                      ),
                    },
                  }}
                  onChange={(event) => {
                    const key = event.target.value;
                    updateRow(row.id, (current) => ({ ...current, key }));
                  }}
                />
                {readOnly ? (
                  <TextField
                    size="small"
                    label="Type"
                    value={typeLabel(row.type)}
                    sx={{ flex: "0 0 11em" }}
                    slotProps={{ input: { readOnly: true } }}
                  />
                ) : (
                  <TextField
                    select
                    size="small"
                    label="Type"
                    value={row.type}
                    sx={{ flex: "0 0 11em" }}
                    onChange={(event) => {
                      const type = event.target.value as ValueType;
                      updateRow(row.id, (current) => withType(current, type));
                    }}
                  >
                    {valueTypes.map(({ type, label }) => (
                      <MenuItem key={type} value={type}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                {renderValue(row, readOnly ? undefined : check?.valueError)}
                {!readOnly && (
                  <IconButton
                    size="small"
                    aria-label={`Remove Other Property ${row.key}`.trim()}
                    color="error"
                    sx={{ marginTop: 0.5 }}
                    onClick={() =>
                      setRows((current) =>
                        current.filter((r) => r.id !== row.id),
                      )
                    }
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>
      {attempted && hasErrors && (
        <Alert severity="warning">
          Correct the highlighted properties to go on
        </Alert>
      )}
    </>
  );

  const editJsonView = (
    <TextField
      multiline
      fullWidth
      minRows={12}
      maxRows={20}
      value={text}
      error={"error" in parsed}
      helperText={
        "error" in parsed
          ? parsed.error
          : "A JSON object. A value can be any JSON, including nested objects and arrays."
      }
      onChange={(event) => {
        setText(event.target.value);
        setImportError(null);
      }}
      slotProps={{
        input: { sx: jsonFieldSx },
        htmlInput: { spellCheck: false, "aria-label": "Other properties" },
      }}
    />
  );

  const viewJsonView = (
    <>
      {"error" in parsed && (
        <Alert severity="warning">
          The JSON in the Edit tab is not valid, so it shows as typed.
        </Alert>
      )}
      <TextField
        multiline
        fullWidth
        minRows={12}
        maxRows={20}
        value={"properties" in parsed ? toText(parsed.properties) : text}
        slotProps={{
          input: { readOnly: true, sx: jsonFieldSx },
          htmlInput: { "aria-label": "Other properties" },
        }}
      />
    </>
  );

  let description = "Each key shows with the __ that the export adds.";
  if (!readOnly) {
    description = "Each key is saved with a __ in front of it.";
    if (shownTabs.includes("kv")) {
      description += " The Key/Value tab adds the __ for you.";
    }
    if (shownTabs.includes("edit")) {
      description +=
        " In the Edit JSON tab, a key can be typed with or without it.";
    }
  }

  return (
    <>
      <Typography color="textPrimary" variant="h6">
        Other Properties
      </Typography>
      <Typography color="textSecondary" variant="body2">
        {description}
      </Typography>
      {shownTabs.length > 1 && (
        <Tabs
          value={tab}
          onChange={(_, value: AnyTab) => changeTab(value)}
          variant="scrollable"
          scrollButtons="auto"
        >
          {shownTabs.map((name) => (
            <Tab
              key={name}
              value={name}
              label={isModelTab(name) ? modelTabLabels[name] : tabLabels[name]}
            />
          ))}
        </Tabs>
      )}
      {isModelTab(tab) && item && (
        <ModelTabView
          key={`${tab}-${importCount}`}
          tab={tab}
          item={item}
          properties={draft}
          onChange={setDraft}
          readOnly={readOnly}
          setError={setModelError}
        />
      )}
      {isModelTab(tab) && modelErrors.size > 0 && (
        <Alert severity="error">
          Fix these fields before you save or change the tab:{" "}
          {[...modelErrors.values()].join("; ")}
        </Alert>
      )}
      {tab === "kv" && keyValueView}
      {tab === "edit" && editJsonView}
      {tab === "view" && viewJsonView}
      {importError && (
        <Alert severity="error" onClose={() => setImportError(null)}>
          {importError}
        </Alert>
      )}
      {readOnly ? (
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
          <Button
            aria-label="Close Other Properties"
            variant="contained"
            onClick={onClose}
          >
            Close
          </Button>
        </Box>
      ) : (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            columnGap: 1,
            paddingTop: 1,
          }}
        >
          <Button
            aria-label="Import other properties from a JSON file"
            variant="outlined"
            startIcon={<UploadFileIcon />}
            onClick={() => fileInput.current?.click()}
          >
            Import JSON
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            data-testid="import-other-properties-input"
            hidden
            onChange={handleFile}
          />
          <Box sx={{ flex: 1 }} />
          <Button
            aria-label="Cancel Other Properties"
            variant="outlined"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            aria-label="Save other properties."
            data-testid="save-other-properties"
            color="primary"
            variant="contained"
            onClick={save}
          >
            Save Changes
          </Button>
        </Box>
      )}
    </>
  );
};

export const OtherPropertiesModal = ({
  open,
  onClose,
  properties,
  onSubmit,
  readOnly,
  tabs,
  item,
}: OtherPropertiesModalProps) => (
  <Modal open={open} onClose={onClose}>
    <Box
      sx={{
        ...modalStyle,
        width: "min(760px, 95vw)",
        minWidth: 0,
        maxHeight: "90%",
        rowGap: 1.5,
      }}
      role="menu"
    >
      <OtherPropertiesEditor
        properties={properties}
        onClose={onClose}
        onSubmit={onSubmit}
        readOnly={readOnly}
        tabs={tabs}
        item={item}
      />
    </Box>
  </Modal>
);
