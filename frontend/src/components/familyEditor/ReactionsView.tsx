import { useState } from "react";
import {
  Box,
  Button,
  Divider,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import {
  Family,
  Mechanism,
  Reaction,
  Species,
} from "../../types/chemistryModels";
import { MechanismCreationModal } from "../modals/MechanismCreationModal";
import {
  addReactionsToMechanism,
  editableMechanisms,
  setReactionMechanisms,
} from "../../helpers/mechanismReactions";
import { defaultPhaseOf } from "../../helpers/phaseDefaults";
import {
  ReactionEditorModal,
  type PhaseSpeciesAddition,
} from "../modals/ReactionEditorModal";
import { EntityHistoryModal } from "../modals/EntityHistoryModal";
import { UUID } from "crypto";
import { generateID } from "../../helpers/localFamilies";
import { ViewProps } from "./ViewProps";
import { useFamilyValidation } from "./FamilyValidationContext";
import { ReactionsTable } from "./ReactionsTable";
import { setGasPhase, SetGasPhaseButton } from "./SetGasPhaseButton";
import { GroupMenuButton } from "./GroupMenuButton";
import { NO_GROUPS, setReactionGroup } from "../../helpers/groups";
import {
  countOf,
  DeleteSelectedButton,
  EditSelectedButton,
  HistorySelectedButton,
} from "./SelectionButtons";
import { removeReactions } from "../../helpers/editorHelpers";
import {
  exportCSVArray,
  importCSVArray,
} from "../../helpers/importExportHelpers";
import {
  parseReactionCsv,
  reactionsToCsvRows,
} from "../../helpers/reactionCsv";
import { useUserPreferences } from "../UserPreferencesContext";

export const ReactionsView = ({
  family,
  updateFamily,
  readOnly,
  canViewHistory,
  onError,
  onSuccess,
  onOpenMechanism,
}: ViewProps) => {
  const { byItem } = useFamilyValidation();
  const { preferences } = useUserPreferences();
  const [reactionsEditorOpen, setReactionsEditorOpen] =
    useState<boolean>(false);
  const [selectedReaction, setSelectedReaction] = useState<Reaction>();
  const [historyReaction, setHistoryReaction] = useState<Reaction | null>(null);
  // The reactions of a new mechanism, while the user names it.
  const [newMechanismReactions, setNewMechanismReactions] = useState<
    Array<UUID>
  >([]);
  const [mechanismModalOpen, setMechanismModalOpen] = useState<boolean>(false);

  // The mechanisms that the user can change.
  const mechanisms = editableMechanisms(family);

  // Makes a mechanism from the selected reactions, with their species and
  // their phases, and opens it.
  const makeMechanism = (newMechanism: Mechanism) => {
    const phase = defaultPhaseOf(family);
    const mechanism = addReactionsToMechanism(
      {
        ...newMechanism,
        familyId: family.id,
        phaseIds: phase ? [phase.id] : [],
      },
      family,
      newMechanismReactions,
    );
    updateFamily({ ...family, mechanisms: [mechanism, ...family.mechanisms] });
    setMechanismModalOpen(false);
    setNewMechanismReactions([]);
    onSuccess?.(
      `Made the mechanism "${mechanism.name}" from ${countOf(mechanism.reactionIds.length, "reaction", "reactions")}.`,
    );
    onOpenMechanism?.(mechanism.id);
  };

  // Adds the selected reactions to a mechanism, with their species and phases.
  const addToMechanism = (mechanismId: UUID, reactionIds: Array<UUID>) => {
    const target = family.mechanisms.find((m) => m.id === mechanismId);
    if (!target) return;
    updateFamily({
      ...family,
      mechanisms: family.mechanisms.map((m) =>
        m.id === mechanismId
          ? addReactionsToMechanism(m, family, reactionIds)
          : m,
      ),
    });
    onSuccess?.(
      `Added ${countOf(reactionIds.length, "reaction", "reactions")} to "${target.name}".`,
    );
  };

  const createReaction = () => {
    const frontendId: UUID = generateID();
    const reaction: Reaction = {
      id: frontendId,
      name: "",
      description: "",
      type: "ARRHENIUS",
      reactants: [],
      products: [],
      attributes: {},
    };
    setSelectedReaction(reaction);
    setReactionsEditorOpen(true);
  };

  const updateReaction = (
    reaction: Reaction,
    phaseSpeciesAdditions: Array<PhaseSpeciesAddition> = [],
    newSpecies: Array<Species> = [],
    mechanismIds?: Array<UUID>,
  ) => {
    const reactionList = [...family.reactions];
    const existingIndex = reactionList.findIndex(
      (element) => element.id === reaction.id,
    );

    if (existingIndex >= 0) {
      reactionList[existingIndex] = { ...reaction };
    } else {
      reactionList.unshift({ ...reaction });
    }

    const updated: Family = {
      ...family,
      // The species that the user made in the reaction editor.
      species: [...newSpecies, ...family.species],
      reactions: reactionList,
      phases: family.phases.map((phase) =>
        phaseSpeciesAdditions.some((addition) => addition.phaseId === phase.id)
          ? {
              ...phase,
              speciesIds: [
                ...new Set([
                  ...phase.speciesIds,
                  ...phaseSpeciesAdditions
                    .filter((addition) => addition.phaseId === phase.id)
                    .flatMap((addition) => addition.speciesIds),
                ]),
              ],
            }
          : phase,
      ),
    };
    // The mechanisms tab of the editor gives the mechanisms of the reaction.
    updateFamily(
      mechanismIds
        ? setReactionMechanisms(updated, reaction.id, mechanismIds)
        : updated,
    );
  };

  const editReaction = (id: UUID) => {
    setSelectedReaction(family.reactions.find((element) => element.id === id));
    setReactionsEditorOpen(true);
  };

  const importReaction = () => {
    importCSVArray()
      .then((rows) => updateFamily(parseReactionCsv(rows, family)))
      .catch((err) => {
        onError?.(
          `The import failed. ${err instanceof Error ? err.message : String(err)}`,
        );
      });
  };
  const exportReaction = () => {
    exportCSVArray(
      reactionsToCsvRows(family, preferences.rateUnits),
      `${family.name.replace(/[^a-zA-Z]/g, "_")}_reactions`,
    );
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          columnGap: "0.5rem",
        }}
      >
        <Typography color="textPrimary" variant="h6">
          Chemical Reactions
        </Typography>
        <Tooltip
          title="Chemical reactions consist of reactants which create products 
            during a certain phase. They can also be tuned with specific parameters given by the 
            reaction type."
        >
          <HelpOutlineIcon fontSize="small" />
        </Tooltip>
      </Box>
      <ReactionsTable
        issues={byItem}
        // The checkboxes select the reactions for these actions. A
        // double-click on a row also opens its editor.
        selectionActions={
          readOnly && !canViewHistory
            ? undefined
            : (ids, clearSelection) => (
                <>
                  {!readOnly && (
                    <EditSelectedButton
                      testId="edit-reaction-button"
                      disabled={ids.length !== 1}
                      onClick={() => editReaction(ids[0])}
                    />
                  )}
                  {canViewHistory && (
                    <HistorySelectedButton
                      testId="history-reaction-button"
                      disabled={ids.length !== 1}
                      onClick={() => {
                        const rx = family.reactions.find(
                          (element) => element.id === ids[0],
                        );
                        if (rx) setHistoryReaction(rx);
                      }}
                    />
                  )}
                  {!readOnly && (
                    <MechanismMenuButton
                      mechanisms={mechanisms}
                      disabled={ids.length === 0}
                      // The selection stays, so that a cancel does not lose
                      // it. The new mechanism opens after the submit.
                      onNew={() => {
                        setNewMechanismReactions(ids);
                        setMechanismModalOpen(true);
                      }}
                      onSelect={(mechanismId) => {
                        addToMechanism(mechanismId, ids);
                        clearSelection();
                      }}
                    />
                  )}
                  {!readOnly && (
                    <>
                      <SetGasPhaseButton
                        family={family}
                        reactionIds={ids}
                        onSet={(phaseId, addMissingSpecies) => {
                          updateFamily(
                            setGasPhase(
                              family,
                              ids,
                              phaseId,
                              addMissingSpecies,
                            ),
                          );
                          clearSelection();
                        }}
                      />
                      <GroupMenuButton
                        label="Set group"
                        testId="set-reaction-group-button"
                        groups={family.reactionGroups ?? []}
                        disabled={ids.length === 0}
                        emptyTitle="This family has no reaction groups. Add a group in the Groups section first."
                        noGroupLabel={
                          (family.reactionGroups ?? []).length > 0
                            ? "No group"
                            : undefined
                        }
                        onSelect={(groupId) => {
                          updateFamily(setReactionGroup(family, ids, groupId));
                          clearSelection();
                        }}
                      />
                      <DeleteSelectedButton
                        testId="delete-reactions-button"
                        disabled={ids.length === 0}
                        message={`This deletes ${countOf(ids.length, "reaction", "reactions")} from the family and from all its mechanisms.`}
                        onDelete={() => {
                          updateFamily(removeReactions(family, ids));
                          clearSelection();
                        }}
                      />
                    </>
                  )}
                </>
              )
        }
        reactions={family.reactions}
        phases={family.phases}
        species={family.species}
        reactionGroups={family.reactionGroups ?? NO_GROUPS}
        // The column counts all mechanisms, as the mechanism list shows them.
        // In a verified version, the mechanisms are the frozen copies.
        mechanisms={family.mechanisms}
        onRowUpdate={readOnly ? undefined : updateReaction}
        onAdd={readOnly ? undefined : createReaction}
        onImport={readOnly ? undefined : importReaction}
        onExport={exportReaction}
        onEdit={readOnly ? undefined : editReaction}
      />
      <MechanismCreationModal
        open={mechanismModalOpen}
        familyId={family.id}
        onClose={() => {
          setMechanismModalOpen(false);
          setNewMechanismReactions([]);
        }}
        onSubmit={makeMechanism}
      />
      <ReactionEditorModal
        open={reactionsEditorOpen}
        onClose={() => {
          setReactionsEditorOpen(false);
          setSelectedReaction(undefined);
        }}
        onUpdate={updateReaction}
        reaction={selectedReaction}
        family={family}
      />
      {historyReaction && (
        <EntityHistoryModal
          open={Boolean(historyReaction)}
          onClose={() => setHistoryReaction(null)}
          familyId={family.id}
          targetType="Reaction"
          targetId={historyReaction.id}
          targetName={historyReaction.name}
          family={family}
        />
      )}
    </Box>
  );
};

type MechanismMenuButtonProps = {
  mechanisms: Array<Mechanism>;
  disabled?: boolean;
  /** Makes a new mechanism from the selected reactions. */
  onNew: () => void;
  /** Adds the selected reactions to a mechanism. */
  onSelect: (mechanismId: UUID) => void;
};

/**
 * A button that opens a menu. The first item makes a new mechanism. The other
 * items are the mechanisms of the family.
 */
const MechanismMenuButton = ({
  mechanisms,
  disabled,
  onNew,
  onSelect,
}: MechanismMenuButtonProps) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const sorted = [...mechanisms].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
  return (
    <>
      <Button
        size="small"
        variant="outlined"
        data-testid="add-reactions-to-mechanism"
        disabled={disabled}
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        Add to a mechanism
      </Button>
      <Menu
        open={anchorEl !== null}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
      >
        <MenuItem
          data-testid="new-mechanism-from-reactions"
          onClick={() => {
            setAnchorEl(null);
            onNew();
          }}
        >
          New mechanism…
        </MenuItem>
        {sorted.length > 0 && <Divider />}
        {sorted.map((mechanism) => (
          <MenuItem
            key={mechanism.id}
            onClick={() => {
              setAnchorEl(null);
              onSelect(mechanism.id);
            }}
          >
            {mechanism.name || "<No Name>"}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};
