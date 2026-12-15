import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Family } from "../types/chemistryModels";
import { ImportResult } from "../helpers/serialization";
import {
  familyFromImportedMechanism,
  ImportConflictMode,
  ImportItemResult,
  ImportPlan,
  ImportPreviewRow,
  planMechanismImport,
} from "../helpers/mechanismImport";
import FileUpload from "./FileUpload";

/** A family that the user can import into. */
export type ImportTargetFamily = { id: string; name: string };

/** What the user selected when they clicked Import. */
export type ImportOutcome =
  | { kind: "new"; family: Family }
  | {
      kind: "existing";
      familyId: string;
      /** The parsed file. The caller adds its mechanism to the family. */
      imported: Family;
      mode: ImportConflictMode;
    };

type ImportMechanismDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The families that the user can import into. */
  families: ImportTargetFamily[];
  /** The family ID or "new" that is selected when the dialog opens. */
  initialTarget?: string;
  /** Loads a family of `families` for the preview. */
  loadFamily: (id: string) => Promise<Family>;
  onImport: (outcome: ImportOutcome) => void;
};

const NEW_FAMILY = "new";

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; family: Family }
  | { status: "error"; message: string };

const resultLabel: Record<ImportItemResult, string> = {
  new: "New",
  existing: "Use existing",
  replaced: "Replace",
};

const resultColor: Record<ImportItemResult, string> = {
  new: "success.main",
  existing: "text.secondary",
  replaced: "warning.main",
};

/** Puts the rows with the same kind, result and note together. */
export const summarizeRows = (rows: ImportPreviewRow[]) => {
  const groups = new Map<string, ImportPreviewRow & { names: string[] }>();
  for (const row of rows) {
    const key = `${row.kind}|${row.result}|${row.note ?? ""}`;
    const group = groups.get(key);
    if (group) {
      group.names.push(row.name);
    } else {
      groups.set(key, { ...row, names: [row.name] });
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    name:
      group.names.length > 4
        ? `${group.names.slice(0, 3).join(", ")} and ${group.names.length - 3} more`
        : group.names.join(", "),
  }));
};

const Count = ({ value, label }: { value: number; label: string }) => (
  <Paper variant="outlined" sx={{ px: 1.5, py: 0.75, minWidth: 96 }}>
    <Typography variant="h6" component="div" lineHeight={1.2}>
      {value}
    </Typography>
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
  </Paper>
);

const Counts = ({ plan, isNew }: { plan: ImportPlan; isNew: boolean }) => (
  <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
    {isNew && <Count value={1} label="New family" />}
    <Count value={plan.counts.species.new} label="New species" />
    {!isNew && (
      <Count value={plan.counts.species.existing} label="Existing species" />
    )}
    <Count value={plan.counts.reactions.new} label="New reactions" />
    {!isNew && (
      <Count
        value={plan.counts.reactions.existing}
        label="Existing reactions"
      />
    )}
  </Box>
);

/**
 * The dialog that imports one mechanism from a file into a family, or into a
 * new family. It shows a preview, and nothing changes until the user clicks
 * Import.
 */
export const ImportMechanismDialog: React.FC<ImportMechanismDialogProps> = ({
  open,
  onClose,
  families,
  initialTarget,
  loadFamily,
  onImport,
}) => {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [target, setTarget] = useState<string>(NEW_FAMILY);
  const [newName, setNewName] = useState<string>("");
  // The last name that the dialog put in the name field from a file.
  const autoName = useRef<string>("");
  const [mode, setMode] = useState<ImportConflictMode>("reuse");
  const [load, setLoad] = useState<LoadState>({ status: "idle" });
  // The file input clears when this changes.
  const [uploadKey, setUploadKey] = useState<number>(0);

  // The parent can make new values on each render, so the effects read
  // them from refs.
  const loadFamilyRef = useRef(loadFamily);
  loadFamilyRef.current = loadFamily;
  const familiesRef = useRef(families);
  familiesRef.current = families;

  // Resets the dialog each time it opens.
  useEffect(() => {
    if (!open) return;
    setResult(null);
    setParseError(null);
    setNewName("");
    autoName.current = "";
    setMode("reuse");
    setUploadKey((k) => k + 1);
    const families = familiesRef.current;
    setTarget(
      initialTarget === NEW_FAMILY ||
        (initialTarget && families.some((f) => f.id === initialTarget))
        ? initialTarget
        : (families[0]?.id ?? NEW_FAMILY),
    );
  }, [open, initialTarget]);

  // Loads the selected family for the preview.
  useEffect(() => {
    if (!open || target === NEW_FAMILY) {
      setLoad({ status: "idle" });
      return;
    }
    let current = true;
    setLoad({ status: "loading" });
    loadFamilyRef.current(target).then(
      (family) => current && setLoad({ status: "ready", family }),
      (e: unknown) =>
        current &&
        setLoad({
          status: "error",
          message: e instanceof Error ? e.message : String(e),
        }),
    );
    return () => {
      current = false;
    };
  }, [open, target]);

  const imported = result?.family ?? null;
  const mechanismName = imported?.mechanisms[0]?.name ?? "";
  const problems = result?.errors ?? [];
  const isNew = target === NEW_FAMILY;
  const targetFamily = load.status === "ready" ? load.family : null;

  const plan = useMemo(() => {
    if (!imported) return null;
    if (!isNew && !targetFamily) return null;
    return planMechanismImport(
      isNew ? null : targetFamily,
      imported,
      mode,
      result?.addedSpecies,
    );
  }, [imported, isNew, targetFamily, mode, result]);

  const onFileParse = (parsed: ImportResult | null, error?: string) => {
    setResult(parsed?.family ? parsed : null);
    setParseError(
      parsed?.family
        ? null
        : (error ??
            (parsed?.errors.map((e) => e.message).join("\n") ||
              "The file could not be read.")),
    );
    // A name that the user typed stays. A name from an earlier file changes.
    if (parsed?.family && (!newName || newName === autoName.current)) {
      autoName.current = parsed.family.mechanisms[0]?.name ?? "";
      setNewName(autoName.current);
    }
  };

  const handleImport = () => {
    if (!imported || !plan) return;
    onImport(
      isNew
        ? {
            kind: "new",
            family: familyFromImportedMechanism(imported, newName),
          }
        : { kind: "existing", familyId: target, imported, mode },
    );
  };

  const canImport =
    Boolean(plan) && (!isNew || newName.trim().length > 0 || !!mechanismName);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      data-testid="import-dialog"
    >
      <DialogTitle>Import a mechanism</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          One mechanism at a time. Nothing changes until you click Import.
        </Typography>

        <FileUpload key={uploadKey} onFileParse={onFileParse} />
        {parseError && (
          <Alert severity="error" sx={{ mt: 1, whiteSpace: "pre-wrap" }}>
            {parseError}
          </Alert>
        )}
        {imported && (
          <Alert severity="info" sx={{ mt: 1 }} data-testid="import-found">
            Found the mechanism &quot;{mechanismName}&quot; with{" "}
            {imported.species.length} species and {imported.reactions.length}{" "}
            reactions.
          </Alert>
        )}
        {problems.length > 0 && (
          <Alert
            severity="warning"
            sx={{ mt: 1 }}
            data-testid="import-problems"
          >
            <Typography variant="body2">
              The file has {problems.length}{" "}
              {problems.length === 1 ? "problem" : "problems"}. The import has
              the items that the parser could read. Fix the problems in the
              editor.
            </Typography>
            <List dense sx={{ maxHeight: "10em", overflowY: "auto" }}>
              {problems.map((problem, index) => (
                <ListItem key={index} sx={{ whiteSpace: "pre-wrap" }}>
                  {problem.message}
                </ListItem>
              ))}
            </List>
          </Alert>
        )}

        <Typography variant="subtitle2" sx={{ mt: 2 }}>
          Import into
        </Typography>
        <RadioGroup
          value={isNew ? NEW_FAMILY : "family"}
          onChange={(e) =>
            setTarget(
              e.target.value === NEW_FAMILY
                ? NEW_FAMILY
                : (families[0]?.id ?? NEW_FAMILY),
            )
          }
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <FormControlLabel
              value="family"
              control={<Radio size="small" />}
              label="A family"
              disabled={families.length === 0}
              data-testid="import-target-family"
            />
            <TextField
              select
              size="small"
              label="Family"
              value={isNew ? "" : target}
              disabled={isNew || families.length === 0}
              onChange={(e) => setTarget(e.target.value)}
              sx={{ minWidth: 240 }}
              slotProps={{ htmlInput: { "data-testid": "import-family" } }}
            >
              {families.map((f) => (
                <MenuItem key={f.id} value={f.id}>
                  {f.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 1 }}>
            <FormControlLabel
              value={NEW_FAMILY}
              control={<Radio size="small" />}
              label="A new family"
              data-testid="import-target-new"
            />
            {isNew && (
              <TextField
                size="small"
                label="Name"
                value={newName}
                placeholder={mechanismName}
                onChange={(e) => setNewName(e.target.value)}
                sx={{ minWidth: 240 }}
                slotProps={{ htmlInput: { "data-testid": "import-new-name" } }}
              />
            )}
          </Box>
        </RadioGroup>

        {!isNew && (
          <>
            <Typography variant="subtitle2" sx={{ mt: 2 }}>
              When a species or reaction is already in the family
            </Typography>
            <RadioGroup
              row
              value={mode}
              onChange={(e) => setMode(e.target.value as ImportConflictMode)}
            >
              <FormControlLabel
                value="reuse"
                control={<Radio size="small" />}
                label="Use the one in the family"
              />
              <FormControlLabel
                value="replace"
                control={<Radio size="small" />}
                label="Replace it with the one in the file"
                data-testid="import-mode-replace"
              />
            </RadioGroup>
          </>
        )}

        {load.status === "loading" && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 2 }}>
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">
              Loading the family...
            </Typography>
          </Box>
        )}
        {load.status === "error" && (
          <Alert severity="error" sx={{ mt: 2 }}>
            The family could not load: {load.message}
          </Alert>
        )}

        {plan && (
          <Box sx={{ mt: 2 }} data-testid="import-preview">
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Preview
            </Typography>
            <Counts plan={plan} isNew={isNew} />
            <TableContainer sx={{ mt: 1, maxHeight: 260 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell>Note</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {summarizeRows(plan.rows).map((row) => (
                    <TableRow key={`${row.kind}|${row.result}|${row.note}`}>
                      <TableCell>
                        {row.names.length > 1 && row.kind !== "Species"
                          ? `${row.kind}s`
                          : row.kind}
                      </TableCell>
                      <TableCell>{row.name}</TableCell>
                      <TableCell sx={{ color: resultColor[row.result] }}>
                        {resultLabel[row.result]}
                      </TableCell>
                      <TableCell>{row.note}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        {isNew && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ mr: "auto", pl: 2 }}
          >
            Makes a draft family in this browser.
          </Typography>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!canImport}
          onClick={handleImport}
          data-testid="import-submit"
        >
          Import
        </Button>
      </DialogActions>
    </Dialog>
  );
};
