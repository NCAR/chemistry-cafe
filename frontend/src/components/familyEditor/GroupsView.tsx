import { useMemo, useState } from "react";
import { Box, Tooltip, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import { UUID } from "crypto";
import { generateID } from "../../helpers/localFamilies";
import {
  deleteReactionGroups,
  deleteSpeciesGroups,
  isGroupNameTaken,
  sortGroups,
} from "../../helpers/groups";
import { ReactionGroup, SpeciesGroup } from "../../types/chemistryModels";
import {
  GroupEditorModal,
  GroupEditorValues,
} from "../modals/GroupEditorModal";
import { ViewProps } from "./ViewProps";
import { GroupTable } from "./GroupTable";
import {
  countOf,
  DeleteSelectedButton,
  EditSelectedButton,
} from "./SelectionButtons";

/** The group that the editor modal shows. No id means a new group. */
type EditorState = { kind: "species" | "reaction"; id?: UUID } | null;

/**
 * Cleans an in-cell edit of a group. An empty name or a name that another
 * group has keeps the old name. A sort order that is not a whole number keeps
 * the old sort order.
 */
function cleanRowUpdate<T extends SpeciesGroup | ReactionGroup>(
  updated: T,
  original: T,
  groups: Array<T>,
): T {
  const name = updated.name.trim();
  const sortOrder =
    updated.sortOrder === null ||
    updated.sortOrder === undefined ||
    Number.isInteger(updated.sortOrder)
      ? (updated.sortOrder ?? null)
      : (original.sortOrder ?? null);
  return {
    ...updated,
    name:
      !name || isGroupNameTaken(groups, name, original.id)
        ? original.name
        : name,
    description: updated.description?.trim() || null,
    sortOrder,
  };
}

/**
 * The Groups section of the family editor. It shows the species groups and
 * the reaction groups of the family, and the user can add, edit, and delete
 * them. A group has no effect on a mechanism.
 */
export const GroupsView = ({ family, updateFamily, readOnly }: ViewProps) => {
  const [editor, setEditor] = useState<EditorState>(null);
  const speciesGroups = useMemo(
    () => sortGroups(family.speciesGroups ?? []),
    [family.speciesGroups],
  );
  const reactionGroups = useMemo(
    () => sortGroups(family.reactionGroups ?? []),
    [family.reactionGroups],
  );
  const reactionCounts = useMemo(() => {
    const counts = new Map<UUID, number>();
    for (const reaction of family.reactions) {
      if (reaction.reactionGroupId) {
        counts.set(
          reaction.reactionGroupId,
          (counts.get(reaction.reactionGroupId) ?? 0) + 1,
        );
      }
    }
    return counts;
  }, [family.reactions]);

  const editedGroup =
    editor?.id === undefined
      ? undefined
      : editor.kind === "species"
        ? speciesGroups.find((group) => group.id === editor.id)
        : reactionGroups.find((group) => group.id === editor.id);

  const saveGroup = (values: GroupEditorValues) => {
    if (!editor) return;
    const id = editor.id ?? generateID();
    const base = {
      id,
      name: values.name,
      description: values.description,
      sortOrder: values.sortOrder,
      otherProperties: values.otherProperties,
    };
    if (editor.kind === "species") {
      const group: SpeciesGroup = {
        ...(editedGroup as SpeciesGroup | undefined),
        ...base,
        speciesIds: values.speciesIds,
      };
      updateFamily({
        ...family,
        speciesGroups: editor.id
          ? speciesGroups.map((existing) =>
              existing.id === id ? group : existing,
            )
          : [...speciesGroups, group],
      });
    } else {
      const group: ReactionGroup = {
        ...(editedGroup as ReactionGroup | undefined),
        ...base,
      };
      updateFamily({
        ...family,
        reactionGroups: editor.id
          ? reactionGroups.map((existing) =>
              existing.id === id ? group : existing,
            )
          : [...reactionGroups, group],
      });
    }
    setEditor(null);
  };

  const updateSpeciesGroupRow = (
    updated: SpeciesGroup,
    original: SpeciesGroup,
  ) => {
    const group = cleanRowUpdate(updated, original, speciesGroups);
    updateFamily({
      ...family,
      speciesGroups: speciesGroups.map((existing) =>
        existing.id === group.id ? group : existing,
      ),
    });
    return group;
  };

  const updateReactionGroupRow = (
    updated: ReactionGroup,
    original: ReactionGroup,
  ) => {
    const group = cleanRowUpdate(updated, original, reactionGroups);
    updateFamily({
      ...family,
      reactionGroups: reactionGroups.map((existing) =>
        existing.id === group.id ? group : existing,
      ),
    });
    return group;
  };

  const reactionGroupDeleteMessage = (ids: Array<UUID>) => {
    const reactions = ids.reduce(
      (total, id) => total + (reactionCounts.get(id) ?? 0),
      0,
    );
    const groups = countOf(ids.length, "reaction group", "reaction groups");
    return reactions === 0
      ? `This deletes ${groups} from the family.`
      : `This deletes ${groups}. ${countOf(reactions, "reaction is", "reactions are")} in them. Those reactions stay in the family, with no group.`;
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        rowGap: 2,
        height: "100%",
        overflowY: "auto",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", columnGap: "0.5rem" }}>
        <Typography color="textPrimary" variant="h6">
          Species Groups
        </Typography>
        <Tooltip title="A species group is a named set of species, for example VOC or RO2. A species can be in more than one group. Groups do not change a mechanism.">
          <HelpOutlineIcon fontSize="small" />
        </Tooltip>
      </Box>
      <GroupTable
        kind="species"
        groups={speciesGroups}
        countOf={(group) => group.speciesIds.length}
        onRowUpdate={readOnly ? undefined : updateSpeciesGroupRow}
        onAdd={readOnly ? undefined : () => setEditor({ kind: "species" })}
        onEdit={
          readOnly ? undefined : (id) => setEditor({ kind: "species", id })
        }
        selectionActions={
          readOnly
            ? undefined
            : (ids, clearSelection) => (
                <>
                  <EditSelectedButton
                    testId="edit-species-group-button"
                    disabled={ids.length !== 1}
                    onClick={() => setEditor({ kind: "species", id: ids[0] })}
                  />
                  <DeleteSelectedButton
                    testId="delete-species-groups-button"
                    disabled={ids.length === 0}
                    message={`This deletes ${countOf(ids.length, "species group", "species groups")} from the family. The species stay in the family.`}
                    onDelete={() => {
                      updateFamily(deleteSpeciesGroups(family, ids));
                      clearSelection();
                    }}
                  />
                </>
              )
        }
      />

      <Box sx={{ display: "flex", alignItems: "center", columnGap: "0.5rem" }}>
        <Typography color="textPrimary" variant="h6">
          Reaction Groups
        </Typography>
        <Tooltip title="A reaction group is a named set of reactions, for example odd-oxygen or C5. A reaction is in one group or in no group. Groups do not change a mechanism.">
          <HelpOutlineIcon fontSize="small" />
        </Tooltip>
      </Box>
      <GroupTable
        kind="reaction"
        groups={reactionGroups}
        countOf={(group) => reactionCounts.get(group.id) ?? 0}
        onRowUpdate={readOnly ? undefined : updateReactionGroupRow}
        onAdd={readOnly ? undefined : () => setEditor({ kind: "reaction" })}
        onEdit={
          readOnly ? undefined : (id) => setEditor({ kind: "reaction", id })
        }
        selectionActions={
          readOnly
            ? undefined
            : (ids, clearSelection) => (
                <>
                  <EditSelectedButton
                    testId="edit-reaction-group-button"
                    disabled={ids.length !== 1}
                    onClick={() => setEditor({ kind: "reaction", id: ids[0] })}
                  />
                  <DeleteSelectedButton
                    testId="delete-reaction-groups-button"
                    disabled={ids.length === 0}
                    message={reactionGroupDeleteMessage(ids)}
                    onDelete={() => {
                      updateFamily(deleteReactionGroups(family, ids));
                      clearSelection();
                    }}
                  />
                </>
              )
        }
      />

      <GroupEditorModal
        open={editor !== null}
        kind={editor?.kind ?? "species"}
        group={editedGroup}
        species={family.species}
        isNameTaken={(name) =>
          isGroupNameTaken(
            editor?.kind === "reaction" ? reactionGroups : speciesGroups,
            name,
            editor?.id,
          )
        }
        onClose={() => setEditor(null)}
        onSubmit={saveGroup}
      />
    </Box>
  );
};
