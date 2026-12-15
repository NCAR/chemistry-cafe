import {
  byGroup,
  ExportComponent,
  ExportModel,
  ExportReaction,
  formatNumber,
  property,
} from "../shared/exportModel";
import { speciesDiagnostics } from "../shared/diagnostics";
import { ExportProblem, reactionProblem } from "../shared/problems";
import { cesmRate, photolysisRateName } from "./rates";
import {
  byName,
  cesmSpecies,
  mechanismRdiags,
  reactionRdiags,
} from "./species";

// Writes a mechanism as the input of the CAM chemistry preprocessor of CESM
// (.in), in the form of the old Chemistry Cafe. The zip file also has a
// table of the species (.species), a report (.rpt) and, if the mechanism
// has species diagnostics, the lines for the CAM namelist (.atm_in).

export type CesmResult = {
  /** The files, by name. */
  files: Record<string, string>;
  problems: ExportProblem[];
};

const GROUP_LINE = "*********************************";

/** Writes one side of a reaction. CAM writes a coefficient as 2*NO2. */
const products = (components: ExportComponent[]) =>
  components.map((c) =>
    c.coefficient === 1 ? c.name : `${formatNumber(c.coefficient)}*${c.name}`,
  );

/** CAM has no coefficients on the reactants, so 2 O is written O + O. */
const reactants = (components: ExportComponent[]) =>
  components.flatMap((c) =>
    Array<string>(Math.max(1, Math.round(c.coefficient))).fill(c.name),
  );

/** Sorts by group, then by the name, as the old Chemistry Cafe did. */
const sorted = (
  reactions: ExportReaction[],
  name: (r: ExportReaction) => string,
) =>
  [...reactions].sort((a, b) => {
    const groups = byGroup({ ...a, index: 0 }, { ...b, index: 0 });
    return groups || byName(name(a), name(b)) || a.index - b.index;
  });

/** Writes the lines of the reactions, with a heading for each group. */
const section = (
  reactions: ExportReaction[],
  line: (r: ExportReaction) => string[],
) => {
  const lines: string[] = [];
  let group: string | null | undefined;
  for (const reaction of reactions) {
    const name = reaction.group?.name ?? null;
    if (name !== group) {
      lines.push(GROUP_LINE, `*** ${name ?? "No group"}`, GROUP_LINE);
      group = name;
    }
    lines.push(...line(reaction));
  }
  return lines;
};

/** Writes the CESM files of a mechanism. */
export const buildCesmFiles = (
  model: ExportModel,
  base: string,
): CesmResult => {
  const problems: ExportProblem[] = [];
  const species = cesmSpecies(model);
  const rdiagNames = new Set(mechanismRdiags(model).map((d) => d.name));
  // The labels of the reactions of each species diagnostic, for the namelist.
  const diagnosticLabels = new Map<string, string[]>();

  /** The products, with the species and reaction diagnostics. */
  const productList = (reaction: ExportReaction, label: string) => {
    const diagnostics = speciesDiagnostics(model, reaction, "cam_chem");
    diagnostics.forEach((d) =>
      diagnosticLabels.set(d, [...(diagnosticLabels.get(d) ?? []), label]),
    );
    const rdiags = reactionRdiags(reaction.properties)
      .filter((d) => rdiagNames.has(d.name))
      .map((d) => `${formatNumber(d.coefficient)}*${d.name}`);
    return [...diagnostics, ...products(reaction.products), ...rdiags];
  };

  const photolysis = sorted(
    model.reactions.filter((r) => r.type === "PHOTOLYSIS"),
    (r) => r.reactants.map((c) => c.name).join(" "),
  );
  const photolysisLines = section(photolysis, (reaction) => {
    const label = photolysisRateName(reaction);
    const left = [...reactants(reaction.reactants), "hv"].join(" + ");
    const right = productList(reaction, label).join(" + ");
    if (property(reaction.properties, "cam_chem", "rate") === undefined) {
      const factor = Number(reaction.v1["scaling factor"] ?? 1);
      if (factor !== 1) {
        problems.push(
          reactionProblem(
            reaction,
            `The file uses the rate ${label} without the scaling factor ${formatNumber(factor)}. Set cam_chem.rate, such as ${label}->,${formatNumber(factor)}*jno2.`,
            "warning",
          ),
        );
      }
    }
    return [`${`[${label}] `.padEnd(30)}${left} -> ${right} `];
  });

  const gas = sorted(
    model.reactions.filter((r) => r.type !== "PHOTOLYSIS"),
    (r) => r.name,
  );
  const reactionLines = section(gas, (reaction) => {
    const label = reaction.name || `R${reaction.index}`;
    const cph = property(reaction.properties, "cam_chem", "cph");
    const tag =
      typeof cph === "number" ? `[${label},cph=${cph}]` : `[${label}]`;
    // The Troe rate of CAM includes [M], but the equation still names M.
    // The app keeps M out of a Troe reaction.
    const third = reaction.type === "TROE" ? ["M"] : [];
    const left = [...reactants(reaction.reactants), ...third].join(" + ");
    const result =
      reaction.reactants.length === 0
        ? { problem: "CESM needs at least one reactant." }
        : cesmRate(reaction);
    if ("problem" in result) {
      problems.push(reactionProblem(reaction, result.problem));
      const right = products(reaction.products).join(" + ");
      return [`* Left out: ${result.problem}`, `* ${tag} ${left} -> ${right}`];
    }
    const right = [...productList(reaction, label), ...third].join(" + ");
    const equation = `${`${tag} `.padEnd(23)}${left}  -> ${right} `;
    return [result.rate ? `${equation.padEnd(80)}; ${result.rate} ` : equation];
  });

  const forcing = property(model.properties, "cam_chem", "external_forcing");
  const forced = Array.isArray(forcing)
    ? (forcing as Array<{ species?: string; forcing?: string }>)
    : [];
  const forcingLines = [
    ...forced
      .filter((f) => f.forcing === "File" && f.species)
      .map((f) => ` ${f.species} <- dataset `),
    ...forced
      .filter((f) => f.forcing === "Code" && f.species)
      .map((f) => ` ${f.species} `),
  ];

  const input = [
    "* Comments",
    `* Mechanism: ${model.name}`,
    `* Family: ${model.familyName}`,
    "* Exported from Chemistry Cafe. The rates use molecule cm-3 units.",
    "",
    "      SPECIES",
    "",
    "      Solution",
    species.solution.join(",\n"),
    "",
    "      End Solution",
    "",
    "",
    "      Fixed",
    species.fixed.map((n) => ` ${n}`).join(","),
    "      End Fixed",
    "",
    "      Col-int",
    " O3 = 0.",
    " O2 = 0.",
    "      End Col-int",
    "",
    "      Not-Transported",
    species.notTransported.map((n) => ` ${n}`).join(",\n"),
    "      End Not-Transported",
    "",
    "   END Species",
    "",
    "",
    "   Solution classes",
    "      Explicit",
    ...species.explicit,
    "      End Explicit",
    "",
    "      Implicit",
    ...species.implicit,
    "      End Implicit",
    "",
    "   End Solution classes",
    "",
    "",
    " CHEMISTRY",
    "      Photolysis",
    ...photolysisLines,
    "      End Photolysis",
    "",
    "      Reactions",
    ...reactionLines,
    "      End Reactions",
    "",
    "      Ext Forcing",
    ...forcingLines,
    "      End Ext Forcing",
    "",
    "      End Chemistry",
    "",
    "      SIMULATION PARAMETERS",
    "",
    "      Version Options",
    "        machine = nec",
    "        model   = cam",
    "        model_architecture = VECTOR",
    "        vector_length = 32",
    "        architecture = hybrid",
    "        namemod = on",
    "      End Version Options",
    "",
    "",
    "      End Simulation Parameters",
    "",
  ].join("\n");

  // The species that appear only as products. The Solution list has only
  // the reactants, as in the old Chemistry Cafe.
  const reactantNames = new Set(
    model.reactions.flatMap((r) => r.reactants.map((c) => c.name)),
  );
  const productsOnly = [
    ...new Set(model.reactions.flatMap((r) => r.products.map((c) => c.name))),
  ]
    .filter((n) => !reactantNames.has(n))
    .sort(byName);

  const report = [
    `Report of the ${model.name} mechanism`,
    "",
    "Species that appear only as products",
    ...(productsOnly.length ? productsOnly.map((n) => ` ${n}`) : [" None"]),
    "",
    "Items that the files leave out or that need a check",
    ...(problems.length
      ? problems.map((p) => ` ${p.severity}: ${p.item}: ${p.message}`)
      : [" None"]),
    "",
  ].join("\n");

  const files: Record<string, string> = {
    [`${base}.in`]: input,
    [`${base}.species`]: [
      "Species_Name;Chemical_Formula;Description;Source;Solver_Method;Wet_Dep;Dry_Dep",
      ...species.report,
      "",
    ].join("\n"),
    [`${base}.rpt`]: report,
  };
  if (diagnosticLabels.size > 0) {
    // The CAM namelist lines that sum the reactions of each diagnostic.
    const lines = [...diagnosticLabels].map(
      ([name, labels]) => ` ${name} = ${labels.join(" + ")}`,
    );
    files[`${base}.atm_in`] = ` '${lines.join("',\n '")} '\n`;
  }
  return { files, problems };
};
