import { useState } from "react";
import { Box, Tooltip, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import {Reaction, ReactionTypeMap} from "../../types/chemistryModels";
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
import {
  countOf,
  DeleteSelectedButton,
  EditSelectedButton,
  HistorySelectedButton,
} from "./SelectionButtons";
import {applyReactionRowUpdate, removeReactions} from "../../helpers/editorHelpers";
import {exportCSV, importCSV} from "../../helpers/importExportHelpers.ts";

export const ReactionsView = ({
  family,
  updateFamily,
  readOnly,
  canViewHistory,
}: ViewProps) => {
  const { byItem } = useFamilyValidation();
  const [reactionsEditorOpen, setReactionsEditorOpen] =
    useState<boolean>(false);
  const [selectedReaction, setSelectedReaction] = useState<Reaction>();
  const [historyReaction, setHistoryReaction] = useState<Reaction | null>(null);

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

    updateFamily({
      ...family,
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
    });
  };

  const editReaction = (id: UUID) => {
    setSelectedReaction(family.reactions.find((element) => element.id === id));
    setReactionsEditorOpen(true);
  };

  const importReaction = () => {
    importCSV(ReactionTypeMap).then((data)=>{
      updateFamily(applyReactionRowUpdate(family,...data as Reaction[]));
    }).catch((err)=>{
      console.log(err);
    })
  }
  const exportReaction = () => {
    console.log(family.reactions)
    exportCSV(ReactionTypeMap,family.reactions,`${family.name.replace(/[^a-zA-Z]/g,"_")}_reactions`)
  }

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
        onRowUpdate={readOnly ? undefined : updateReaction}
        onAdd={readOnly ? undefined : createReaction}
        onImport={importReaction}
        onExport={exportReaction}
        onEdit={readOnly ? undefined : editReaction}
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
