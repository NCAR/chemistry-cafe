import {
  byGroup,
  ExportComponent,
  ExportModel,
  ExportReaction,
  property,
  rateParameter,
} from "../shared/exportModel";

// Writes a mechanism as a LaTeX table for a paper. Each row has the number,
// the equation and the rate constant of a reaction. The preview of the export
// dialog renders the same cells with KaTeX.

export type LatexGrouping = "type" | "group" | "none";

export type LatexOptions = {
  /** If true, the file is a full document. If false, it is only the table. */
  fullDocument: boolean;
  /** If true, the equations use \ce from the mhchem package. */
  mhchem: boolean;
  groupBy: LatexGrouping;
};

export const defaultLatexOptions: LatexOptions = {
  fullDocument: true,
  mhchem: true,
  groupBy: "type",
};

export type LatexRow =
  | { kind: "heading"; text: string }
  | {
      kind: "reaction";
      number: number;
      reactionId: string;
      /** The equation, in LaTeX. With mhchem it is a \ce command. */
      equation: string;
      /** The rate constant, in LaTeX math without the $ signs. */
      rate: string;
    };

const typeLabels: Record<string, string> = {
  ARRHENIUS: "Arrhenius",
  BRANCHED_NO_RO2: "Branched",
  EMISSION: "Emission",
  FIRST_ORDER_LOSS: "First-order loss",
  PHOTOLYSIS: "Photolysis",
  SURFACE: "Surface",
  TAYLOR_SERIES: "Taylor series",
  TERNARY_CHEMICAL_ACTIVATION: "Ternary chemical activation",
  TERNARY_CHEMICAL_ACTIVATION_JPL19: "Ternary chemical activation (JPL-19)",
  TROE: "Troe",
  TUNNELING: "Tunneling",
  USER_DEFINED: "User defined",
};

const TEXT_ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};

/**
 * Escapes the characters that LaTeX gives a meaning to, for text mode. All
 * the characters are replaced in one pass, so a replacement is not escaped
 * again.
 */
export const escapeLatex = (text: string) =>
  text.replace(/[\\&%$#_{}~^]/g, (c) => TEXT_ESCAPES[c] ?? `\\${c}`);

/** Writes a name in math mode as upright text. */
const mathName = (name: string) => `\\textrm{${escapeLatex(name)}}`;

/** Writes a number in LaTeX math: 3\times10^{-12}, 0.6 or 300. */
export const latexNumber = (value: number): string => {
  const abs = Math.abs(value);
  if (abs === 0) return "0";
  if (abs >= 1e-3 && abs < 1e5) return String(Number(value.toPrecision(6)));
  // Rounds before the split, so that 9.9999999e-12 gives 10^{-11}.
  const [mantissa, exponent] = value.toExponential(5).split("e");
  const m = String(Number(mantissa));
  const e = String(Number(exponent));
  return m === "1"
    ? `10^{${e}}`
    : m === "-1"
      ? `-10^{${e}}`
      : `${m}\\times10^{${e}}`;
};

const coefficientText = (coefficient: number) =>
  coefficient === 1 ? "" : `${Number(coefficient.toPrecision(6))}`;

/** Writes one side of an equation. */
const side = (components: ExportComponent[], mhchem: boolean) => {
  if (components.length === 0) return mhchem ? "" : "\\varnothing";
  return components
    .map((c) => {
      const coefficient = coefficientText(c.coefficient);
      if (mhchem) {
        // mhchem reads an underscore as a subscript, so it is escaped. A name
        // with a brace, a backslash, ~ or ^ would break the \ce command, so it
        // is upright text in a group.
        const name = /[{}\\~^]/.test(c.name)
          ? `{${mathName(c.name)}}`
          : c.name.replace(/([_&%$#])/g, "\\$1");
        return coefficient ? `${coefficient} ${name}` : name;
      }
      const name = mathName(c.name);
      return coefficient ? `${coefficient}\\,${name}` : name;
    })
    .join(" + ");
};

/** Writes the equation of a reaction. */
export const latexEquation = (reaction: ExportReaction, mhchem: boolean) => {
  const photolysis = reaction.type === "PHOTOLYSIS";
  const left = side(reaction.reactants, mhchem);
  const right = side(reaction.products, mhchem);
  if (mhchem) {
    const reactants = photolysis ? `${left} + h\\nu` : left;
    return `\\ce{${reactants} -> ${right}}`;
  }
  const reactants = photolysis ? `${left} + h\\nu` : left;
  return `$${reactants} \\rightarrow ${right}$`;
};

/** Writes A exp(C/T) (T/D)^B (1 + E P), without the terms that are 1. */
const arrheniusTex = (reaction: ExportReaction) => {
  const a = rateParameter(reaction, "A", 1);
  const b = rateParameter(reaction, "B");
  const c = rateParameter(reaction, "C");
  const d = rateParameter(reaction, "D", 300);
  const e = rateParameter(reaction, "E");
  const terms = [latexNumber(a)];
  if (c !== 0) terms.push(`\\exp(${latexNumber(c)}/T)`);
  if (b !== 0) terms.push(`(T/${latexNumber(d)})^{${latexNumber(b)}}`);
  if (e !== 0) terms.push(`(1 + ${latexNumber(e)}\\,P)`);
  return terms.join("\\,");
};

/**
 * Writes the k0, kinf, or kint part of a Troe reaction. A JPL-19 reaction
 * has a reference temperature D for each part. A Troe reaction uses 300 K.
 */
const troePart = (
  reaction: ExportReaction,
  prefix: "k0" | "kinf" | "kint",
  withD = false,
) => {
  const a = rateParameter(reaction, `${prefix}_A`, 1);
  const b = rateParameter(reaction, `${prefix}_B`);
  const c = rateParameter(reaction, `${prefix}_C`);
  const d = withD ? rateParameter(reaction, `${prefix}_D`, 298) : 300;
  const terms = [latexNumber(a)];
  if (c !== 0) terms.push(`\\exp(${latexNumber(c)}/T)`);
  if (b !== 0) terms.push(`(T/${latexNumber(d)})^{${latexNumber(b)}}`);
  return terms.join("\\,");
};

const scaled = (text: string, reaction: ExportReaction) => {
  const factor = rateParameter(reaction, "scaling factor", 1);
  return factor === 1 ? text : `${latexNumber(factor)}\\,${text}`;
};

/** Writes the rate constant of a reaction, in LaTeX math. */
export const latexRate = (reaction: ExportReaction): string => {
  switch (reaction.type) {
    case "ARRHENIUS":
      return arrheniusTex(reaction);
    case "TROE":
    case "TERNARY_CHEMICAL_ACTIVATION": {
      const n = rateParameter(reaction, "N", 1);
      const parts = [
        `k_0 = ${troePart(reaction, "k0")}`,
        `k_\\infty = ${troePart(reaction, "kinf")}`,
        `F_c = ${latexNumber(rateParameter(reaction, "Fc", 0.6))}`,
      ];
      if (n !== 1) parts.push(`N = ${latexNumber(n)}`);
      return parts.join(",\\ ");
    }
    case "TERNARY_CHEMICAL_ACTIVATION_JPL19": {
      const n = rateParameter(reaction, "N", 1);
      const parts = [
        `k_0 = ${troePart(reaction, "k0", true)}`,
        `k_\\infty = ${troePart(reaction, "kinf", true)}`,
        `k_{\\mathrm{int}} = ${troePart(reaction, "kint", true)}`,
        `F_c = ${latexNumber(rateParameter(reaction, "Fc", 0.6))}`,
      ];
      if (n !== 1) parts.push(`N = ${latexNumber(n)}`);
      return parts.join(",\\ ");
    }
    case "TUNNELING": {
      const a = rateParameter(reaction, "A", 1);
      const b = rateParameter(reaction, "B");
      const c = rateParameter(reaction, "C");
      const terms = [latexNumber(a)];
      if (b !== 0) terms.push(`\\exp(${latexNumber(-b)}/T)`);
      if (c !== 0) terms.push(`\\exp(${latexNumber(c)}/T^3)`);
      return terms.join("\\,");
    }
    case "TAYLOR_SERIES": {
      const coefficients = Array.isArray(reaction.v1["taylor coefficients"])
        ? (reaction.v1["taylor coefficients"] as number[])
        : [];
      const series = coefficients
        .map((c, i) =>
          i === 0
            ? latexNumber(c)
            : `${latexNumber(c)}\\,T${i === 1 ? "" : `^{${i}}`}`,
        )
        .join(" + ");
      return series
        ? `${arrheniusTex(reaction)}\\,(${series})`
        : arrheniusTex(reaction);
    }
    case "PHOTOLYSIS": {
      const label =
        property(reaction.properties, "cam_chem", "rate") ??
        property(reaction.properties, "tuvx", "label") ??
        reaction.name;
      return scaled(label ? `j_{${mathName(String(label))}}` : "j", reaction);
    }
    case "SURFACE":
      return `\\gamma = ${latexNumber(rateParameter(reaction, "reaction probability", 1))}`;
    case "BRANCHED_NO_RO2":
      return [
        `X = ${latexNumber(rateParameter(reaction, "X"))}`,
        `Y = ${latexNumber(rateParameter(reaction, "Y"))}`,
        `a_0 = ${latexNumber(rateParameter(reaction, "a0"))}`,
        `n = ${latexNumber(rateParameter(reaction, "n"))}`,
      ].join(",\\ ");
    default:
      return scaled("\\text{user defined}", reaction);
  }
};

/** Gives the rows of the table, with a heading row before each group. */
export const latexRows = (
  model: ExportModel,
  groupBy: LatexGrouping,
  mhchem: boolean,
): LatexRow[] => {
  const groupOf = (r: ExportReaction): string | null =>
    groupBy === "type"
      ? (typeLabels[r.type] ?? r.type)
      : groupBy === "group"
        ? (r.group?.name ?? "No group")
        : null;
  const reactions = [...model.reactions];
  if (groupBy === "type") {
    reactions.sort(
      (a, b) =>
        (groupOf(a) ?? "").localeCompare(groupOf(b) ?? "") || a.index - b.index,
    );
  } else if (groupBy === "group") {
    reactions.sort(byGroup);
  }

  const rows: LatexRow[] = [];
  let current: string | null = null;
  reactions.forEach((reaction, i) => {
    const group = groupOf(reaction);
    if (group !== null && group !== current) {
      rows.push({ kind: "heading", text: group });
      current = group;
    }
    rows.push({
      kind: "reaction",
      number: i + 1,
      reactionId: reaction.id,
      equation: latexEquation(reaction, mhchem),
      rate: latexRate(reaction),
    });
  });
  return rows;
};

/** Writes the LaTeX file of a mechanism. */
export const buildLatex = (model: ExportModel, options: LatexOptions) => {
  const rows = latexRows(model, options.groupBy, options.mhchem);
  const caption = `Reactions of the ${escapeLatex(model.name)} mechanism. The rate constants use molecule and cm$^{3}$ units, $T$ is the temperature in K and $P$ is the pressure in Pa.`;
  const table = [
    "\\begin{longtable}{rll}",
    `\\caption{${caption}} \\\\`,
    "\\hline",
    "\\# & Reaction & Rate constant \\\\",
    "\\hline",
    "\\endhead",
    ...rows.map((row) =>
      row.kind === "heading"
        ? `\\multicolumn{3}{l}{\\textbf{${escapeLatex(row.text)}}} \\\\`
        : `${row.number} & ${row.equation} & $${row.rate}$ \\\\`,
    ),
    "\\hline",
    "\\end{longtable}",
  ];
  if (!options.fullDocument) {
    const packages = ["longtable", ...(options.mhchem ? ["mhchem"] : [])];
    return [
      `% The table needs these packages: ${packages.join(", ")}.`,
      ...table,
      "",
    ].join("\n");
  }
  return [
    "\\documentclass{article}",
    "\\usepackage{longtable}",
    ...(options.mhchem ? ["\\usepackage[version=4]{mhchem}"] : []),
    "\\begin{document}",
    ...table,
    "\\end{document}",
    "",
  ].join("\n");
};
