import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import type { JsonValue, OtherProperties } from "../OtherPropertiesModal";

/** The kind of item whose other properties the modal edits. */
export type OtherPropertiesItem =
  | "species"
  | "reaction"
  | "photolysis"
  | "mechanism";

/** A tab that edits the values of one model with named fields. */
export type ModelTab =
  | "camChem"
  | "wrfChem"
  | "tuvx"
  | "henrysLaw"
  | "references";

export const modelTabLabels: Record<ModelTab, string> = {
  camChem: "CAM-chem",
  wrfChem: "WRF-Chem",
  tuvx: "TUV-x",
  henrysLaw: "Henry's law",
  references: "References",
};

/** The stored key that each model tab edits. */
const tabKeys: Record<ModelTab, string> = {
  camChem: "cam_chem",
  wrfChem: "wrf_chem",
  tuvx: "tuvx",
  henrysLaw: "henrys_law",
  references: "references",
};

/** Gives the model tabs of an item, in order. */
export const modelTabsFor = (item?: OtherPropertiesItem): Array<ModelTab> => {
  switch (item) {
    case "species":
      return ["camChem", "henrysLaw"];
    case "reaction":
      return ["camChem", "wrfChem", "references"];
    case "photolysis":
      return ["camChem", "wrfChem", "tuvx"];
    case "mechanism":
      return ["camChem", "wrfChem"];
    default:
      return [];
  }
};

export const isModelTab = (tab: string): tab is ModelTab => tab in tabKeys;

// A plain decimal number with an optional exponent, such as 1e-12.
const NUMBER_PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

const isObject = (value: unknown): value is Record<string, JsonValue> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Gives the value at a path of keys, or undefined. */
export const getIn = (properties: OtherProperties, path: Array<string>) =>
  path.reduce<JsonValue | undefined>(
    (value, key) => (isObject(value) ? value[key] : undefined),
    properties,
  );

/**
 * Sets the value at a path of keys. An undefined value removes the key, and
 * an object that becomes empty is removed too, so a cleared field leaves no
 * empty "cam_chem": {}.
 */
export const setIn = (
  properties: OtherProperties,
  path: Array<string>,
  value: JsonValue | undefined,
): OtherProperties => {
  const [key, ...rest] = path;
  const next = { ...properties };
  const child =
    rest.length === 0
      ? value
      : setIn(isObject(next[key]) ? next[key] : {}, rest, value);
  if (
    child === undefined ||
    (isObject(child) && Object.keys(child).length === 0)
  ) {
    delete next[key];
  } else {
    next[key] = child;
  }
  return next;
};

type TabContext = {
  properties: OtherProperties;
  onChange: (properties: OtherProperties) => void;
  readOnly: boolean;
  /** Marks a field as not valid, or valid again with undefined. */
  setError: (id: string, message: string | undefined) => void;
};

const Context = createContext<TabContext>({
  properties: {},
  onChange: () => {},
  readOnly: true,
  setError: () => {},
});

const keyText = (path: Array<string>) => `__${path.join(".")}`;

/** The stored key under a field, so the user can find it in Key/Value. */
const KeyHint = ({ path }: { path: Array<string> }) => (
  <Typography
    variant="caption"
    color="textSecondary"
    sx={{ fontFamily: "monospace", overflowWrap: "anywhere" }}
  >
    {keyText(path)}
  </Typography>
);

const Field = ({
  path,
  children,
}: {
  path: Array<string>;
  children: ReactNode;
}) => (
  <Box sx={{ display: "flex", flexDirection: "column", rowGap: 0.25 }}>
    {children}
    <KeyHint path={path} />
  </Box>
);

const Grid = ({ children }: { children: ReactNode }) => (
  <Box
    sx={{
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14em), 1fr))",
      gap: 2,
    }}
  >
    {children}
  </Box>
);

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <Box sx={{ display: "flex", flexDirection: "column", rowGap: 1 }}>
    <Typography variant="subtitle2" color="textPrimary">
      {title}
    </Typography>
    {children}
  </Box>
);

/** A choice from a list. "Not set" removes the key. */
const SelectField = ({
  label,
  path,
  options,
}: {
  label: string;
  path: Array<string>;
  options: Array<[JsonValue, string]>;
}) => {
  const { properties, onChange, readOnly } = useContext(Context);
  const value = getIn(properties, path);
  const index = options.findIndex(([option]) => option === value);
  // A stored value that is not in the list still shows, so it is not lost.
  const unknown = value !== undefined && index < 0;
  return (
    <Field path={path}>
      <TextField
        select
        size="small"
        label={label}
        value={unknown ? "unknown" : index < 0 ? "" : String(index)}
        disabled={readOnly}
        onChange={(event) => {
          const selected = event.target.value;
          if (selected === "unknown") return;
          onChange(
            setIn(
              properties,
              path,
              selected === "" ? undefined : options[Number(selected)][0],
            ),
          );
        }}
      >
        <MenuItem value="">
          <em>Not set</em>
        </MenuItem>
        {options.map(([, text], i) => (
          <MenuItem key={text} value={String(i)}>
            {text}
          </MenuItem>
        ))}
        {unknown && (
          <MenuItem value="unknown">{JSON.stringify(value)}</MenuItem>
        )}
      </TextField>
    </Field>
  );
};

/** A text value. Empty text removes the key. */
const TextValue = ({
  label,
  path,
  multiline = false,
  placeholder,
}: {
  label: string;
  path: Array<string>;
  multiline?: boolean;
  placeholder?: string;
}) => {
  const { properties, onChange, readOnly } = useContext(Context);
  const value = getIn(properties, path);
  return (
    <Field path={path}>
      <TextField
        size="small"
        label={label}
        placeholder={placeholder}
        multiline={multiline}
        maxRows={6}
        value={value === undefined || value === null ? "" : String(value)}
        slotProps={{ input: { readOnly }, inputLabel: { shrink: true } }}
        onChange={(event) =>
          onChange(
            setIn(
              properties,
              path,
              event.target.value === "" ? undefined : event.target.value,
            ),
          )
        }
      />
    </Field>
  );
};

/**
 * A number input. It keeps the typed text, and stores the number only when
 * the text is a number. Other text marks the tab as not valid.
 */
const NumberInput = ({
  label,
  value,
  errorId,
  onCommit,
}: {
  label: string;
  value: JsonValue | undefined;
  errorId: string;
  onCommit: (value: number | undefined) => void;
}) => {
  const { readOnly, setError } = useContext(Context);
  const [text, setText] = useState(
    value === undefined || value === null ? "" : String(value),
  );
  // A field that goes away, such as a removed table row, is no longer an
  // error.
  useEffect(() => () => setError(errorId, undefined), [errorId, setError]);
  const trimmed = text.trim();
  const error =
    trimmed !== "" && !NUMBER_PATTERN.test(trimmed)
      ? "Enter a number"
      : undefined;
  return (
    <TextField
      size="small"
      label={label}
      value={text}
      error={error !== undefined}
      helperText={error}
      slotProps={{
        input: { readOnly },
        htmlInput: { inputMode: "decimal" },
        inputLabel: { shrink: true },
      }}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const nextTrimmed = next.trim();
        if (nextTrimmed === "") {
          setError(errorId, undefined);
          onCommit(undefined);
        } else if (NUMBER_PATTERN.test(nextTrimmed)) {
          setError(errorId, undefined);
          onCommit(Number(nextTrimmed));
        } else {
          setError(errorId, `${label}: enter a number`);
        }
      }}
    />
  );
};

const NumberValue = ({
  label,
  path,
}: {
  label: string;
  path: Array<string>;
}) => {
  const { properties, onChange } = useContext(Context);
  return (
    <Field path={path}>
      <NumberInput
        label={label}
        value={getIn(properties, path)}
        errorId={keyText(path)}
        onCommit={(value) => onChange(setIn(properties, path, value))}
      />
    </Field>
  );
};

/** A list of names, such as species names. An empty list removes the key. */
const NamesField = ({
  label,
  path,
}: {
  label: string;
  path: Array<string>;
}) => {
  const { properties, onChange, readOnly } = useContext(Context);
  const value = getIn(properties, path);
  const names = Array.isArray(value) ? value.map(String) : [];
  return (
    <Field path={path}>
      <Autocomplete
        multiple
        freeSolo
        disabled={readOnly}
        options={[]}
        value={names}
        onChange={(_, next) =>
          onChange(
            setIn(
              properties,
              path,
              next.length === 0
                ? undefined
                : next.map((name) => String(name).trim()),
            ),
          )
        }
        renderTags={(selected, getTagProps) =>
          selected.map((name, index) => {
            const { key, ...itemProps } = getTagProps({ index });
            return <Chip key={key} size="small" label={name} {...itemProps} />;
          })
        }
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label={`${label} (${names.length})`}
            placeholder={readOnly ? undefined : "Type a name and press Enter"}
          />
        )}
      />
    </Field>
  );
};

type Column = {
  key: string;
  label: string;
  kind: "text" | "number" | "select" | "flag" | "side";
  /** The choices of a select column. */
  options?: Array<string>;
};

type Side = { species?: string; group?: string };

/**
 * A table of objects, such as the external forcing of each species. Each
 * row is one object of the stored array.
 */
const TableField = ({
  label,
  path,
  columns,
  newRow,
}: {
  label: string;
  path: Array<string>;
  columns: Array<Column>;
  newRow: Record<string, JsonValue>;
}) => {
  const { properties, onChange, readOnly } = useContext(Context);
  const value = getIn(properties, path);
  const rows = Array.isArray(value) ? value.filter(isObject) : [];
  // A new row gets a new key, so the number inputs start again.
  const [version, setVersion] = useState(0);
  const save = (next: Array<Record<string, JsonValue>>) =>
    onChange(setIn(properties, path, next.length === 0 ? undefined : next));
  const setCell = (index: number, key: string, cell: JsonValue | undefined) =>
    save(
      rows.map((row, i) => {
        if (i !== index) return row;
        const copy = { ...row };
        if (cell === undefined) delete copy[key];
        else copy[key] = cell;
        return copy;
      }),
    );

  const renderCell = (
    row: Record<string, JsonValue>,
    index: number,
    column: Column,
  ) => {
    const cell = row[column.key];
    const name = `${column.label} ${index + 1}`;
    switch (column.kind) {
      case "number":
        return (
          <NumberInput
            label={name}
            value={cell}
            errorId={`${keyText(path)}[${index}].${column.key}`}
            onCommit={(next) => setCell(index, column.key, next)}
          />
        );
      case "select":
        return (
          <TextField
            select
            size="small"
            value={typeof cell === "string" ? cell : ""}
            disabled={readOnly}
            slotProps={{ htmlInput: { "aria-label": name } }}
            onChange={(event) => setCell(index, column.key, event.target.value)}
          >
            {(column.options ?? []).map((option) => (
              <MenuItem key={option} value={option}>
                {option}
              </MenuItem>
            ))}
          </TextField>
        );
      case "flag":
        // The old app stored the flag as "T" or "F".
        return (
          <Checkbox
            checked={cell === "T"}
            disabled={readOnly}
            inputProps={{ "aria-label": name }}
            onChange={(event) =>
              setCell(index, column.key, event.target.checked ? "T" : "F")
            }
          />
        );
      case "side": {
        const side: Side = isObject(cell) ? (cell as Side) : {};
        const kind = side.group !== undefined ? "group" : "species";
        return (
          <Box sx={{ display: "flex", columnGap: 0.5 }}>
            <TextField
              select
              size="small"
              value={kind}
              disabled={readOnly}
              sx={{ flex: "0 0 7.5em" }}
              slotProps={{ htmlInput: { "aria-label": `${name} kind` } }}
              onChange={(event) =>
                setCell(index, column.key, {
                  [event.target.value]: side.species ?? side.group ?? "",
                })
              }
            >
              <MenuItem value="species">Species</MenuItem>
              <MenuItem value="group">Group</MenuItem>
            </TextField>
            <TextField
              size="small"
              value={side.species ?? side.group ?? ""}
              slotProps={{
                input: { readOnly },
                htmlInput: { "aria-label": name },
              }}
              onChange={(event) =>
                setCell(index, column.key, { [kind]: event.target.value })
              }
            />
          </Box>
        );
      }
      default:
        return (
          <TextField
            size="small"
            value={cell === undefined || cell === null ? "" : String(cell)}
            slotProps={{
              input: { readOnly },
              htmlInput: { "aria-label": name },
            }}
            onChange={(event) => setCell(index, column.key, event.target.value)}
          />
        );
    }
  };

  return (
    <Section title={label}>
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {columns.map((column) => (
                <TableCell key={column.key}>{column.label}</TableCell>
              ))}
              {!readOnly && <TableCell />}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length + 1}>
                  <Typography variant="body2" color="textSecondary">
                    None
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map((row, index) => (
              <TableRow key={`${version}-${index}`}>
                {columns.map((column) => (
                  <TableCell key={column.key}>
                    {renderCell(row, index, column)}
                  </TableCell>
                ))}
                {!readOnly && (
                  <TableCell padding="none">
                    <IconButton
                      size="small"
                      color="error"
                      aria-label={`Remove ${label} ${index + 1}`}
                      onClick={() => {
                        setVersion((v) => v + 1);
                        save(rows.filter((_, i) => i !== index));
                      }}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", columnGap: 1 }}>
        {!readOnly && (
          <Button
            size="small"
            startIcon={<AddIcon />}
            aria-label={`Add ${label}`}
            onClick={() => save([...rows, newRow])}
          >
            Add
          </Button>
        )}
        <KeyHint path={path} />
      </Box>
    </Section>
  );
};

/** A list of texts, such as references. */
const TextListField = ({
  label,
  path,
}: {
  label: string;
  path: Array<string>;
}) => {
  const { properties, onChange, readOnly } = useContext(Context);
  const value = getIn(properties, path);
  const texts = Array.isArray(value) ? value.map(String) : [];
  const save = (next: Array<string>) =>
    onChange(setIn(properties, path, next.length === 0 ? undefined : next));
  return (
    <Section title={label}>
      {texts.length === 0 && (
        <Typography variant="body2" color="textSecondary">
          None
        </Typography>
      )}
      {texts.map((text, index) => (
        <Box
          key={index}
          sx={{ display: "flex", columnGap: 1, alignItems: "flex-start" }}
        >
          <TextField
            size="small"
            fullWidth
            multiline
            maxRows={6}
            value={text}
            slotProps={{
              input: { readOnly },
              htmlInput: { "aria-label": `${label} ${index + 1}` },
            }}
            onChange={(event) =>
              save(texts.map((t, i) => (i === index ? event.target.value : t)))
            }
          />
          {!readOnly && (
            <IconButton
              size="small"
              color="error"
              aria-label={`Remove ${label} ${index + 1}`}
              onClick={() => save(texts.filter((_, i) => i !== index))}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
      ))}
      <Box sx={{ display: "flex", alignItems: "center", columnGap: 1 }}>
        {!readOnly && (
          <Button
            size="small"
            startIcon={<AddIcon />}
            aria-label={`Add ${label}`}
            onClick={() => save([...texts, ""])}
          >
            Add
          </Button>
        )}
        <KeyHint path={path} />
      </Box>
    </Section>
  );
};

const flag: Array<[JsonValue, string]> = [
  [0, "No"],
  [1, "Yes"],
];

const speciesDiagnosticsColumns: Array<Column> = [
  { key: "name", label: "Name", kind: "text" },
  { key: "first", label: "First", kind: "side" },
  { key: "second", label: "Second", kind: "side" },
];
const newSpeciesDiagnostic = {
  name: "",
  first: { species: "" },
  second: { species: "" },
};

const CamChemTab = ({ item }: { item: OtherPropertiesItem }) => {
  const c = ["cam_chem"];
  switch (item) {
    case "species":
      return (
        <>
          <Grid>
            <SelectField
              label="Solver method"
              path={[...c, "solve"]}
              options={[
                ["implicit", "Implicit"],
                ["explicit", "Explicit"],
              ]}
            />
            <SelectField
              label="Source"
              path={[...c, "source"]}
              options={[
                ["none", "No emissions"],
                ["emitted", "Emissions"],
                ["LBC", "Surface boundary condition"],
              ]}
            />
            <SelectField
              label="Aerosol"
              path={[...c, "aerosol"]}
              options={[
                [0, "Not an aerosol"],
                [1, "Aerosol"],
              ]}
            />
            <SelectField
              label="Transport"
              path={[...c, "transport"]}
              options={[
                ["transported", "Transported"],
                ["not-transported", "Not transported"],
              ]}
            />
            <SelectField
              label="Wet deposition"
              path={[...c, "wet_dep"]}
              options={flag}
            />
            <SelectField
              label="Dry deposition"
              path={[...c, "dry_dep"]}
              options={flag}
            />
          </Grid>
          <NamesField
            label="External (aerosol) packages"
            path={[...c, "externals"]}
          />
        </>
      );
    case "reaction":
      return (
        <>
          <Grid>
            <NumberValue
              label="Chemical potential heating rate"
              path={[...c, "cph"]}
            />
          </Grid>
          <TableField
            label="Reaction diagnostics"
            path={[...c, "rdiags"]}
            columns={[
              { key: "name", label: "Diagnostic", kind: "text" },
              { key: "coefficient", label: "Coefficient", kind: "number" },
            ]}
            newRow={{ name: "", coefficient: 1 }}
          />
        </>
      );
    case "photolysis":
      return (
        <Grid>
          <TextValue
            label="CESM rate"
            path={[...c, "rate"]}
            placeholder="For example jno2"
          />
        </Grid>
      );
    case "mechanism":
      return (
        <>
          <NamesField
            label="External (aerosol) packages"
            path={[...c, "externals"]}
          />
          <NamesField label="Fixed species" path={[...c, "fixed"]} />
          <NamesField
            label="Not transported species"
            path={[...c, "not_transported"]}
          />
          <TableField
            label="Externally forced species"
            path={[...c, "external_forcing"]}
            columns={[
              { key: "species", label: "Species", kind: "text" },
              {
                key: "forcing",
                label: "Source",
                kind: "select",
                options: ["None", "File", "Code"],
              },
            ]}
            newRow={{ species: "", forcing: "File" }}
          />
          <TableField
            label="Reaction diagnostics"
            path={[...c, "rdiags"]}
            columns={[
              { key: "name", label: "Name", kind: "text" },
              { key: "formula", label: "Formula", kind: "text" },
              { key: "cesm_namelist", label: "In namelist", kind: "flag" },
            ]}
            newRow={{ name: "", formula: "", cesm_namelist: "T" }}
          />
          <TableField
            label="Species diagnostics"
            path={[...c, "species_diagnostics"]}
            columns={speciesDiagnosticsColumns}
            newRow={newSpeciesDiagnostic}
          />
        </>
      );
  }
};

const WrfChemTab = ({ item }: { item: OtherPropertiesItem }) => {
  const { properties } = useContext(Context);
  const w = ["wrf_chem"];
  if (item === "photolysis") {
    return (
      <Grid>
        <NumberValue
          label="Coefficient"
          path={[...w, "photo_rate_coefficient"]}
        />
        <TextValue
          label="WRF photolysis rate"
          path={[...w, "photo_rate"]}
          placeholder="For example no2"
        />
      </Grid>
    );
  }
  if (item === "mechanism") {
    return (
      <TableField
        label="Species diagnostics"
        path={[...w, "species_diagnostics"]}
        columns={speciesDiagnosticsColumns}
        newRow={newSpeciesDiagnostic}
      />
    );
  }
  const code = getIn(properties, [...w, "custom_rate_code"]);
  return (
    <>
      <Grid>
        <TextValue
          label="WRF rate"
          path={[...w, "custom_rate"]}
          placeholder="Empty: use the CAM-chem rate"
        />
      </Grid>
      {typeof code === "string" && (
        <Field path={[...w, "custom_rate_code"]}>
          <TextField
            size="small"
            label="Fortran function (read only)"
            multiline
            maxRows={14}
            value={code}
            slotProps={{
              input: {
                readOnly: true,
                sx: { fontFamily: "monospace", fontSize: "0.8rem" },
              },
            }}
          />
        </Field>
      )}
    </>
  );
};

const HenrysLawTab = () => {
  const h = ["henrys_law"];
  const pairs: Array<[string, string, string, string]> = [
    ["KH at 298 K", "kh_298", "ΔH / R [K]", "dh_r"],
    ["K1 at 298 K", "k1_298", "ΔH1 / R [K]", "dh1_r"],
    ["K2 at 298 K", "k2_298", "ΔH2 / R [K]", "dh2_r"],
  ];
  return (
    <>
      <Grid>
        <SelectField
          label="Dissociation"
          path={[...h, "type"]}
          options={[
            [0, "Not yet specified"],
            [1, "[H+, anion]"],
            [2, "[OH-, cation]"],
            [3, "Not applicable"],
          ]}
        />
        <TextValue
          label="Source data"
          path={[...h, "sources"]}
          placeholder="Where did this come from?"
        />
      </Grid>
      <Grid>
        {pairs.flatMap(([kLabel, kKey, hLabel, hKey]) => [
          <TextValue key={kKey} label={kLabel} path={[...h, kKey]} />,
          <TextValue key={hKey} label={hLabel} path={[...h, hKey]} />,
        ])}
      </Grid>
      <Typography variant="body2" color="textSecondary">
        K(T) = K298 · exp(ΔH/R · (1/T − 1/298)). The old Chemistry Cafe wrote
        these values to the KPP .hnr file of WRF and BOXMOX.
      </Typography>
    </>
  );
};

export type ModelTabViewProps = {
  tab: ModelTab;
  item: OtherPropertiesItem;
  properties: OtherProperties;
  onChange: (properties: OtherProperties) => void;
  readOnly: boolean;
  setError: (id: string, message: string | undefined) => void;
};

/** The content of one model tab. */
export const ModelTabView = ({
  tab,
  item,
  properties,
  onChange,
  readOnly,
  setError,
}: ModelTabViewProps) => {
  const key = tabKeys[tab];
  const value = properties[key];
  const expectsList = tab === "references";
  const [adding, setAdding] = useState(false);
  const label = modelTabLabels[tab];
  if (value === undefined && !adding) {
    return (
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          rowGap: 1,
          paddingY: 2,
        }}
      >
        <Typography variant="body2" color="textSecondary">
          This item has no {label} values.
        </Typography>
        {!readOnly && (
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => setAdding(true)}
          >
            Add {label} values
          </Button>
        )}
      </Box>
    );
  }
  // A value of another shape can only be edited in Key/Value or Edit JSON.
  if (
    value !== undefined &&
    (expectsList ? !Array.isArray(value) : !isObject(value))
  ) {
    return (
      <Alert severity="info">
        The value of __{key} is not {expectsList ? "a list" : "an object"}, so
        this tab cannot show it. Edit it in the Key/Value or Edit JSON tab.
      </Alert>
    );
  }
  return (
    <Context.Provider value={{ properties, onChange, readOnly, setError }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          rowGap: 2,
          maxHeight: "55vh",
          overflowY: "auto",
          paddingTop: 1,
          paddingRight: 0.5,
        }}
      >
        {tab === "camChem" && <CamChemTab item={item} />}
        {tab === "wrfChem" && <WrfChemTab item={item} />}
        {tab === "tuvx" && (
          <Grid>
            <TextValue
              label="TUV-x photolysis label"
              path={["tuvx", "label"]}
              placeholder="For example j_no2"
            />
          </Grid>
        )}
        {tab === "henrysLaw" && <HenrysLawTab />}
        {tab === "references" && (
          <TextListField label="References" path={["references"]} />
        )}
      </Box>
    </Context.Provider>
  );
};
