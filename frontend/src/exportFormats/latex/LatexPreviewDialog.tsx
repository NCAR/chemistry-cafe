import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  SxProps,
  Theme,
  Typography,
} from "@mui/material";
import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import React, { useMemo, useState } from "react";
import { buildExportModel } from "../shared/exportModel";
import {
  buildLatex,
  defaultLatexOptions,
  LatexGrouping,
  LatexOptions,
  LatexRow,
  latexRows,
} from "./latex";
import { downloadBlob, textFile } from "../shared/files";
import { ExportPreviewProps } from "../types";

/** Renders LaTeX math as HTML. A cell that KaTeX cannot read shows as red text. */
const renderMath = (tex: string) =>
  katex.renderToString(tex, { throwOnError: false });

/**
 * The styles of a tab panel. Both panels stay laid out on top of each other,
 * and the panel that is not selected is invisible. With display: none, the
 * browser must lay out the large table again each time that it shows.
 */
const panel = (active: boolean): SxProps<Theme> => ({
  position: "absolute",
  inset: 0,
  visibility: active ? "visible" : "hidden",
  contain: "strict",
});

/**
 * The rendered table. A large mechanism has more than a thousand cells, and
 * KaTeX is slow. Thus the HTML is made one time for each set of rows, and
 * React.memo stops a render when only the tab or the copy state changes.
 */
const PreviewTable = React.memo(function PreviewTable({
  rows,
  active,
}: {
  rows: LatexRow[];
  active: boolean;
}) {
  const body = useMemo(
    () =>
      rows.map((row, i) =>
        row.kind === "heading" ? (
          <TableRow key={`h${i}`}>
            <TableCell colSpan={3} sx={{ fontWeight: 600 }}>
              {row.text}
            </TableCell>
          </TableRow>
        ) : (
          <TableRow key={row.reactionId}>
            <TableCell>{row.number}</TableCell>
            <TableCell
              dangerouslySetInnerHTML={{ __html: renderMath(row.equation) }}
            />
            <TableCell
              dangerouslySetInnerHTML={{ __html: renderMath(row.rate) }}
            />
          </TableRow>
        ),
      ),
    [rows],
  );
  return (
    <TableContainer
      sx={{ ...panel(active), border: 1, borderColor: "divider" }}
    >
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            <TableCell sx={{ width: "3em" }}>#</TableCell>
            <TableCell sx={{ width: "45%" }}>Reaction</TableCell>
            <TableCell>Rate constant</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>{body}</TableBody>
      </Table>
    </TableContainer>
  );
});

/**
 * Shows the LaTeX table of a mechanism with the math rendered, and the source
 * that the user downloads. The user can change the options of the table.
 */
export const LatexPreviewDialog: React.FC<ExportPreviewProps> = ({
  open,
  onClose,
  onDownloaded,
  target,
  fileName,
}) => {
  const [options, setOptions] = useState<LatexOptions>(defaultLatexOptions);
  const [tab, setTab] = useState<"preview" | "source">("preview");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "refused">(
    "idle",
  );

  const model = useMemo(
    () => buildExportModel(target.mechanism, target.family),
    [target],
  );
  // The preview always uses mhchem, because KaTeX renders both forms the same.
  const rows = useMemo(
    () => latexRows(model, options.groupBy, true),
    [model, options.groupBy],
  );
  const tex = useMemo(() => buildLatex(model, options), [model, options]);
  const file = `${fileName}.tex`;

  const set = (change: Partial<LatexOptions>) => {
    setOptions((current) => ({ ...current, ...change }));
    setCopyState("idle");
  };

  const copy = () => {
    navigator.clipboard?.writeText(tex).then(
      () => setCopyState("copied"),
      () => setCopyState("refused"),
    );
  };

  const download = () => {
    downloadBlob(textFile(tex, "application/x-tex"), file);
    onDownloaded?.();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="lg"
      data-testid="latex-preview"
    >
      <DialogTitle>LaTeX table: {target.mechanism.name}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Preview the rendered table, then copy or download the LaTeX.
        </Typography>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            columnGap: 2,
            mb: 1,
          }}
        >
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={options.fullDocument}
                onChange={(e) => set({ fullDocument: e.target.checked })}
              />
            }
            label="Full .tex document"
          />
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={options.mhchem}
                onChange={(e) => set({ mhchem: e.target.checked })}
                data-testid="latex-mhchem"
              />
            }
            label="Chemical names with mhchem"
          />
          <TextField
            select
            size="small"
            label="Group by"
            value={options.groupBy}
            onChange={(e) => set({ groupBy: e.target.value as LatexGrouping })}
            sx={{ minWidth: 180 }}
            slotProps={{ htmlInput: { "data-testid": "latex-group-by" } }}
          >
            <MenuItem value="type">Reaction type</MenuItem>
            <MenuItem value="group">Reaction group</MenuItem>
            <MenuItem value="none">No groups</MenuItem>
          </TextField>
        </Box>
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          sx={{ borderBottom: 1, borderColor: "divider" }}
        >
          <Tab
            value="preview"
            label="Preview"
            data-testid="latex-tab-preview"
          />
          <Tab
            value="source"
            label={`LaTeX source (${file})`}
            data-testid="latex-tab-source"
            sx={{ textTransform: "none" }}
          />
        </Tabs>
        {/* Both panels stay in the page, so that the source is always ready
            to copy. Only the selected panel shows. */}
        <Box sx={{ position: "relative", height: 480, mt: 1 }}>
          <PreviewTable rows={rows} active={tab === "preview"} />
          <Box
            component="pre"
            data-testid="latex-source"
            sx={{
              ...panel(tab === "source"),
              m: 0,
              p: 1,
              overflow: "auto",
              fontSize: "0.75rem",
              bgcolor: "action.hover",
              borderRadius: 1,
            }}
          >
            {tex}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ mr: "auto", pl: 2 }}
        >
          The table breaks across pages with longtable.
        </Typography>
        <Button onClick={copy} data-testid="latex-copy">
          {copyState === "copied"
            ? "Copied"
            : copyState === "refused"
              ? "Copy refused"
              : "Copy source"}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          onClick={download}
          data-testid="latex-download"
        >
          Download .tex
        </Button>
      </DialogActions>
    </Dialog>
  );
};
