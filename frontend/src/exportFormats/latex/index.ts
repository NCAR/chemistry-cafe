import { buildExportModel } from "../shared/exportModel";
import { textFile } from "../shared/files";
import { ExportFormat } from "../types";
import { buildLatex, defaultLatexOptions } from "./latex";
import { LatexPreviewDialog } from "./LatexPreviewDialog";

// A LaTeX table of the reactions for a paper. The dialog opens a preview
// with options before the download.

export const latexTable: ExportFormat = {
  id: "latex",
  label: "LaTeX table",
  description:
    "A table of the reactions for a paper (.tex). A preview shows before the download.",
  group: "Other formats",
  extension: "tex",
  // A table for a paper does not need a valid mechanism.
  validate: false,
  Preview: LatexPreviewDialog,
  write: ({ mechanism, family }) =>
    textFile(
      buildLatex(buildExportModel(mechanism, family), defaultLatexOptions),
      "application/x-tex",
    ),
};
