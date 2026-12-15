import { ExportComponent, ExportReaction } from "./exportModel";

// A format can fail to express some reactions or species. The writer leaves
// these out of the file and gives a problem for each one.

export type ExportProblem = {
  /** "error": the file leaves the item out. "warning": the file has it, but check it. */
  severity: "error" | "warning";
  /** The ID of the reaction, if the problem is about one reaction. */
  reactionId?: string;
  /** The name or the equation of the item. */
  item: string;
  message: string;
};

const sideText = (components: ExportComponent[]) =>
  components
    .map((c) => (c.coefficient === 1 ? c.name : `${c.coefficient} ${c.name}`))
    .join(" + ");

/** Gives the equation of a reaction as plain text. */
export const equationText = (reaction: ExportReaction) =>
  `${sideText(reaction.reactants) || "(none)"} -> ${sideText(reaction.products) || "(none)"}`;

/** Gives the name of a reaction, or its equation when it has no name. */
export const reactionLabel = (reaction: ExportReaction) =>
  reaction.name
    ? `${reaction.name}: ${equationText(reaction)}`
    : equationText(reaction);

export const reactionProblem = (
  reaction: ExportReaction,
  message: string,
  severity: ExportProblem["severity"] = "error",
): ExportProblem => ({
  severity,
  reactionId: reaction.id,
  item: reactionLabel(reaction),
  message,
});
