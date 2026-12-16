import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  Paper,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import { DataGrid, GridColDef } from "@mui/x-data-grid";
import { useNavigate, useSearchParams } from "react-router-dom";
import { UUID } from "crypto";
import { Header, Footer } from "../components/HeaderFooter";
import { getFamily, getFamilyVersion } from "../API/API_GetMethods";
import { apiToFrontendFamily } from "../helpers/backendInteractions";
import { editableMechanisms } from "../helpers/mechanismReactions";
import {
  ComparedItem,
  compareMechanisms,
  CompareStatus,
  countByStatus,
} from "../helpers/mechanismCompare";
import { useUserPreferences } from "../components/UserPreferencesContext";
import { useCustomTheme } from "../components/CustomThemeContext";
import {
  DataViewFooter,
  DataViewToolbar,
} from "../components/familyEditor/DataViewToolbar";
import { Family } from "../types/chemistryModels";
import "../styles/Dashboard.css";

/** A mechanism that the page can compare: a live mechanism, or a verified version. */
type Choice = {
  /** The value of the select: "live:<mechanism>" or "version:<family version>:<mechanism>". */
  value: string;
  label: string;
  mechanismId: UUID;
  familyVersionId?: UUID;
};

const choiceValue = (mechanismId?: string | null, versionId?: string | null) =>
  mechanismId
    ? versionId
      ? `version:${versionId}:${mechanismId}`
      : `live:${mechanismId}`
    : "";

const statusLabels: Record<CompareStatus, string> = {
  onlyA: "Only in A",
  onlyB: "Only in B",
  changed: "Changed",
  same: "Same",
};

type ItemKind = "reactions" | "species" | "phases";

/** Loads a family from the browser drafts or from the server. */
const loadFamily = async (familyId: string): Promise<Family> => {
  const drafts: Array<Family> = JSON.parse(
    localStorage.getItem("localFamilies") || "[]",
  );
  const draft = drafts.find((f) => f.id === familyId);
  if (draft) return draft;
  return apiToFrontendFamily(await getFamily(familyId as UUID));
};

/** Compares two mechanisms of one family. The URL holds the choices. */
export const CompareMechanisms: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { preferences } = useUserPreferences();
  const { theme } = useCustomTheme();
  const familyId = params.get("family");
  const ignoreCase = params.get("ignoreCase") === "1";
  const valueA = choiceValue(params.get("a"), params.get("aVersion"));
  const valueB = choiceValue(params.get("b"), params.get("bVersion"));

  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The frozen family of each verified version, by family version ID.
  const [versions, setVersions] = useState<Record<string, Family>>({});
  // The versions that are loading, so that each loads only one time.
  const loading = useRef(new Set<string>());
  const [kind, setKind] = useState<ItemKind>("reactions");
  const [shown, setShown] = useState<Array<CompareStatus>>([
    "onlyA",
    "onlyB",
    "changed",
  ]);

  useEffect(() => {
    if (!familyId) {
      setError("The URL does not name a family.");
      return;
    }
    setFamily(null);
    setError(null);
    loadFamily(familyId)
      .then(setFamily)
      .catch(() =>
        setError("You cannot see this family, or it does not exist."),
      );
  }, [familyId]);

  const choices = useMemo<Array<Choice>>(() => {
    if (!family) return [];
    const liveChoices = editableMechanisms(family).map((m) => ({
      value: choiceValue(m.id),
      label: `${m.name || "<No Name>"} (live)`,
      mechanismId: m.id,
    }));
    const versionChoices = (family.verifiedVersions ?? []).map((v) => ({
      value: choiceValue(v.mechanismId, v.familyVersionId),
      label: `${v.name} (verified ${v.verifiedDate.slice(0, 10)})`,
      mechanismId: v.mechanismId,
      familyVersionId: v.familyVersionId,
    }));
    // In alphabetical order. Numbers sort by value, so "P2" comes before "P10".
    return [...liveChoices, ...versionChoices].sort((x, y) =>
      x.label.localeCompare(y.label, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    );
  }, [family]);
  const choiceA = choices.find((c) => c.value === valueA);
  const choiceB = choices.find((c) => c.value === valueB);

  // Loads the frozen family of each chosen verified version.
  useEffect(() => {
    if (!familyId) return;
    for (const choice of [choiceA, choiceB]) {
      const versionId = choice?.familyVersionId;
      if (!versionId || versions[versionId] || loading.current.has(versionId))
        continue;
      loading.current.add(versionId);
      getFamilyVersion(familyId as UUID, versionId)
        .then((api) =>
          setVersions((current) => ({
            ...current,
            [versionId]: apiToFrontendFamily(api),
          })),
        )
        .catch(() => setError("The verified version did not load."));
    }
  }, [familyId, choiceA, choiceB, versions]);

  const familyOf = (choice?: Choice) =>
    choice?.familyVersionId
      ? versions[choice.familyVersionId]
      : (family ?? undefined);
  const familyA = familyOf(choiceA);
  const familyB = familyOf(choiceB);

  const comparison = useMemo(() => {
    if (!choiceA || !choiceB || !familyA || !familyB) return null;
    try {
      return compareMechanisms(
        { family: familyA, mechanismId: choiceA.mechanismId },
        { family: familyB, mechanismId: choiceB.mechanismId },
        { ignoreCase, rateUnits: preferences.rateUnits },
      );
    } catch {
      return null;
    }
  }, [choiceA, choiceB, familyA, familyB, ignoreCase, preferences.rateUnits]);

  // Changes the URL, so that the page can be shared.
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };
  const choose = (side: "a" | "b", value: string) => {
    const choice = choices.find((c) => c.value === value);
    update({
      [side]: choice?.mechanismId ?? null,
      [`${side}Version`]: choice?.familyVersionId ?? null,
    });
  };
  const swap = () =>
    update({
      a: params.get("b"),
      aVersion: params.get("bVersion"),
      b: params.get("a"),
      bVersion: params.get("aVersion"),
    });

  const items: Array<ComparedItem<unknown>> = comparison
    ? comparison[kind]
    : [];
  const counts = countByStatus(items);
  const rows = items
    .map((item, index) => ({ ...item, id: index }))
    .filter((item) => shown.includes(item.status));

  // A cell with one line of text. The full text shows as a tooltip.
  const textCell = (value: string) => (
    <Typography noWrap title={value}>
      {value}
    </Typography>
  );
  const changesText = (row: ComparedItem<unknown>) =>
    row.changes
      .map((c) => `${c.field}: ${c.a || "<none>"} → ${c.b || "<none>"}`)
      .join("; ");

  const columns: Array<GridColDef> = [
    {
      field: "status",
      headerName: "Status",
      width: 120,
      valueGetter: (value: CompareStatus) => statusLabels[value],
      renderCell: (cell) => textCell(cell.value),
    },
    {
      field: "label",
      headerName: kind === "reactions" ? "Reaction" : "Name",
      flex: 1,
      minWidth: 200,
      renderCell: (cell) => textCell(cell.value),
    },
    {
      field: "changes",
      headerName: "Changes (A → B)",
      flex: 2,
      minWidth: 260,
      sortable: false,
      valueGetter: (_value, row) => changesText(row),
      renderCell: (cell) => textCell(cell.value),
    },
  ];

  // The filters of the toolbar: one for each status, in the style of the
  // problems filter of the family tables.
  const statusFilters = (
    <>
      {(Object.keys(statusLabels) as Array<CompareStatus>).map((status) => (
        <Chip
          key={status}
          size="small"
          variant={shown.includes(status) ? "filled" : "outlined"}
          label={`${statusLabels[status]} (${counts[status]})`}
          onClick={() =>
            setShown((current) =>
              current.includes(status)
                ? current.filter((s) => s !== status)
                : [...current, status],
            )
          }
          aria-pressed={shown.includes(status)}
          data-testid={`show-${status}`}
        />
      ))}
    </>
  );

  // A field that lists the mechanisms. The user can type to find one.
  const picker = (side: "a" | "b", value: string) => (
    <Autocomplete
      size="small"
      options={choices}
      value={choices.find((c) => c.value === value) ?? null}
      onChange={(_, choice) => choose(side, choice?.value ?? "")}
      getOptionLabel={(c) => c.label}
      isOptionEqualToValue={(option, selected) =>
        option.value === selected.value
      }
      renderInput={(input) => (
        <TextField
          {...input}
          label={side === "a" ? "Mechanism A" : "Mechanism B"}
        />
      )}
      sx={{ minWidth: 260, flex: "1 1 260px" }}
      data-testid={`compare-${side}`}
    />
  );

  return (
    <div className="layout-dashboard">
      <header>
        <Header />
      </header>
      <Paper square component="main" className="content-dashboard">
        <Button
          size="small"
          startIcon={<ArrowBackIcon fontSize="small" />}
          onClick={() => navigate(familyId ? `/editor?id=${familyId}` : "/")}
          sx={{ mb: 1 }}
        >
          Back to the family
        </Button>
        <Typography variant="h5" sx={{ mb: 2 }}>
          Compare mechanisms{family ? ` of ${family.name}` : ""}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {!error && !family && <CircularProgress />}
        {family && (
          <>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 1.5,
                mb: 2,
              }}
            >
              {picker("a", valueA)}
              <Tooltip title="Swap A and B">
                <IconButton aria-label="Swap A and B" onClick={swap}>
                  <SwapHorizIcon />
                </IconButton>
              </Tooltip>
              {picker("b", valueB)}
              <FormControlLabel
                control={
                  <Checkbox
                    checked={ignoreCase}
                    onChange={(event) =>
                      update({ ignoreCase: event.target.checked ? "1" : null })
                    }
                  />
                }
                label="Ignore case in names"
              />
            </Box>
            {(!choiceA || !choiceB) && (
              <Typography color="textSecondary">
                Select two mechanisms.
              </Typography>
            )}
            {choiceA && choiceB && !comparison && <CircularProgress />}
            {comparison && (
              <>
                <Tabs value={kind} onChange={(_, value) => setKind(value)}>
                  <Tab value="reactions" label="Reactions" />
                  <Tab value="species" label="Species" />
                  <Tab value="phases" label="Phases" />
                </Tabs>
                <Box sx={{ height: 600, display: "flex", mt: 1 }}>
                  <DataGrid
                    rows={rows}
                    columns={columns}
                    // The search replaces the filter panel, as in the family
                    // tables.
                    disableColumnFilter
                    disableRowSelectionOnClick
                    initialState={{
                      density: "compact",
                      pagination: { paginationModel: { pageSize: 20 } },
                    }}
                    pageSizeOptions={[5, 10, 20, 100]}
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
                      footer: { totalCount: items.length },
                      toolbar: {
                        searchPlaceholder: `Search ${kind}`,
                        filters: statusFilters,
                      },
                    }}
                  />
                </Box>
              </>
            )}
          </>
        )}
      </Paper>
      <footer>
        <Footer />
      </footer>
    </div>
  );
};

export default CompareMechanisms;
