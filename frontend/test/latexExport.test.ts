import { describe, expect, it } from "vitest";
import katex from "katex";
import "katex/contrib/mhchem";
import { buildExportModel } from "../src/exportFormats/shared/exportModel";
import {
  buildLatex,
  defaultLatexOptions,
  escapeLatex,
  latexNumber,
  latexRows,
} from "../src/exportFormats/latex/latex";
import { buildExportFamily, withJpl19Reaction } from "./fixtures/exportFixture";

const model = () => {
  const { family, mechanism } = buildExportFamily();
  return buildExportModel(mechanism, family);
};

const reactionRow = (rows: ReturnType<typeof latexRows>, id: string) =>
  rows.find((r) => r.kind === "reaction" && r.reactionId === id) as Extract<
    ReturnType<typeof latexRows>[number],
    { kind: "reaction" }
  >;

describe("latexNumber", () => {
  it("writes small and large numbers with a power of ten", () => {
    expect(latexNumber(3e-12)).toBe("3\\times10^{-12}");
    expect(latexNumber(1e-12)).toBe("10^{-12}");
    expect(latexNumber(-1500)).toBe("-1500");
    expect(latexNumber(0.6)).toBe("0.6");
    expect(latexNumber(0)).toBe("0");
  });

  it("rounds before it writes the power of ten", () => {
    expect(latexNumber(9.9999999e-12)).toBe("10^{-11}");
    expect(latexNumber(1.23456789e-12)).toBe("1.23457\\times10^{-12}");
  });
});

describe("escapeLatex", () => {
  it("escapes the special characters", () => {
    expect(escapeLatex("jo3_a & 50%")).toBe("jo3\\_a \\& 50\\%");
  });

  it("escapes a backslash one time", () => {
    expect(escapeLatex("a\\b{c}~^")).toBe(
      "a\\textbackslash{}b\\{c\\}\\textasciitilde{}\\textasciicircum{}",
    );
  });
});

describe("latexRows", () => {
  it("writes the equation and the rate of each reaction type", () => {
    const m = model();
    const rows = latexRows(m, "none", true);
    const row = (name: string) =>
      reactionRow(rows, m.reactions.find((r) => r.name === name)!.id);

    expect(row("jo3_a").equation).toBe("\\ce{O3 + h\\nu -> O1D + O2}");
    expect(row("jo3_a").rate).toBe("j_{\\textrm{jo3\\_a}}");
    expect(row("NO_O3").rate).toBe("3\\times10^{-12}\\,\\exp(-1500/T)");
    expect(row("O_O2_M").rate).toBe("6\\times10^{-34}\\,(T/300)^{-2.4}");
    expect(row("NO_O_M").rate).toBe(
      "k_0 = 9.1\\times10^{-32}\\,(T/300)^{-1.5},\\ k_\\infty = 3\\times10^{-11},\\ F_c = 0.6",
    );
    expect(row("usr_CO_OH").equation).toBe("\\ce{CO -> 0.5 CO2}");
    expect(row("usr_CO_OH").rate).toBe("\\text{user defined}");
    expect(row("N2O5_aer").equation).toBe("\\ce{NO2 -> 2 NO}");
    expect(row("N2O5_aer").rate).toBe("\\gamma = 0.1");
  });

  it("writes the k0, kinf, and kint parts of a JPL-19 reaction with their reference temperatures", () => {
    const { family } = buildExportFamily();
    const edited = withJpl19Reaction(family);
    const m = buildExportModel(edited.mechanisms[0], edited);
    const rows = latexRows(m, "none", true);
    const jpl19 = reactionRow(rows, "reaction-jpl19");
    expect(jpl19.rate).toBe(
      "k_0 = 6.9\\times10^{-33}\\,(T/298)^{-2.1},\\ k_\\infty = 1.1\\times10^{-12}\\,(T/298)^{1.3},\\ k_{\\mathrm{int}} = 1.85\\times10^{-13}\\,\\exp(-65/T),\\ F_c = 0.6",
    );
  });

  it("writes the equations without mhchem", () => {
    const m = model();
    const rows = latexRows(m, "none", false);
    const jo3 = reactionRow(rows, m.reactions[0].id);
    expect(jo3.equation).toBe(
      "$\\textrm{O3} + h\\nu \\rightarrow \\textrm{O1D} + \\textrm{O2}$",
    );
  });

  it("puts a heading before each type or group", () => {
    const m = model();
    const headings = (groupBy: "type" | "group" | "none") =>
      latexRows(m, groupBy, true)
        .filter((r) => r.kind === "heading")
        .map((r) => (r as { text: string }).text);

    expect(headings("type")).toEqual([
      "Arrhenius",
      "Photolysis",
      "Surface",
      "Troe",
      "User defined",
    ]);
    expect(headings("group")).toEqual(["odd-oxygen", "No group"]);
    expect(headings("none")).toEqual([]);
  });

  it("numbers the reactions in the order of the table", () => {
    const rows = latexRows(model(), "type", true).filter(
      (r) => r.kind === "reaction",
    );
    expect(rows.map((r) => (r as { number: number }).number)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it("gives cells that KaTeX can render, also for odd names", () => {
    const { family, mechanism } = buildExportFamily();
    // Names and a photolysis label with the characters that LaTeX gives a
    // meaning to.
    const odd: typeof family = {
      ...family,
      species: family.species.map((s) =>
        s.name === "CO" ? { ...s, name: "C{O~x^y\\z_1&%#$" } : s,
      ),
      reactions: family.reactions.map((r) =>
        r.type === "PHOTOLYSIS"
          ? { ...r, otherProperties: { tuvx: { label: "j~a^b\\c{" } } }
          : r,
      ),
    };
    const models = [model(), buildExportModel(odd.mechanisms[0], odd)];
    for (const [m, mhchem] of models.flatMap((m) =>
      [true, false].map((x) => [m, x] as const),
    )) {
      for (const row of latexRows(m, "type", mhchem)) {
        if (row.kind !== "reaction") continue;
        const equation = row.equation.replace(/^\$|\$$/g, "");
        expect(() =>
          katex.renderToString(equation, { throwOnError: true }),
        ).not.toThrow();
        expect(() =>
          katex.renderToString(row.rate, { throwOnError: true }),
        ).not.toThrow();
      }
    }
  });
});

describe("buildLatex", () => {
  it("writes a full document with longtable and mhchem", () => {
    const tex = buildLatex(model(), defaultLatexOptions);
    expect(tex).toMatch(/^\\documentclass\{article\}/);
    expect(tex).toContain("\\usepackage{longtable}");
    expect(tex).toContain("\\usepackage[version=4]{mhchem}");
    expect(tex).toContain("\\multicolumn{3}{l}{\\textbf{Arrhenius}} \\\\");
    expect(tex).toContain(
      "1 & \\ce{NO + O3 -> NO2 + O2} & $3\\times10^{-12}\\,\\exp(-1500/T)$ \\\\",
    );
    expect(tex.trim()).toMatch(/\\end\{document\}$/);
  });

  it("writes only the table, with a comment that lists the packages", () => {
    const tex = buildLatex(model(), {
      fullDocument: false,
      mhchem: false,
      groupBy: "none",
    });
    expect(tex).not.toContain("\\documentclass");
    expect(tex).toMatch(/^% The table needs these packages: longtable\./);
    expect(tex).toContain("\\begin{longtable}{rll}");
  });
});
