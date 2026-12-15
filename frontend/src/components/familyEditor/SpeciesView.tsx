import { useState } from "react";
import { Box, Tooltip, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import { Species, SpeciesTypeMap } from "../../types/chemistryModels";
import {
  addSpeciesByName,
  applySpeciesRowUpdate,
} from "../../helpers/editorHelpers";
import { SpeciesListModal } from "../modals/SpeciesListModal";
import { SpeciesEditorModal } from "../modals/SpeciesEditorModal";
import { UUID } from "crypto";
import { generateID } from "../../helpers/localFamilies";
import { ViewProps } from "./ViewProps";
import { useFamilyValidation } from "./FamilyValidationContext";
import { SpeciesTable } from "./SpeciesTable";
import {
  countOf,
  DeleteSelectedButton,
  EditSelectedButton,
  HistorySelectedButton,
} from "./SelectionButtons";
import { EntityHistoryModal } from "../modals/EntityHistoryModal";
import { exportCSV, importCSV } from "../../helpers/importExportHelpers.ts";
import {
  addSpeciesToGroup,
  NO_GROUPS,
  removeSpeciesFromAllGroups,
  removeSpeciesFromGroup,
  setGroupsOfSpecies,
} from "../../helpers/groups";
import { GroupMenuButton } from "./GroupMenuButton";
import { formatEquation } from "../../helpers/equationParser";

/** The number of reactions that the delete message names. */
const DELETE_MESSAGE_REACTIONS = 5;

export const SpeciesView = ({
  family,
  updateFamily,
  readOnly,
  canViewHistory,
  onError,
  onSuccess,
}: ViewProps) => {
  const { byItem } = useFamilyValidation();
  const [speciesEditorOpen, setSpeciesEditorOpen] = useState<boolean>(false);
  const [selectedSpecies, setSelectedSpecies] = useState<Species>();
  const [historySpecies, setHistorySpecies] = useState<Species | null>(null);
  const [speciesListOpen, setSpeciesListOpen] = useState<boolean>(false);

  /** Adds a species for each new name in the pasted list. */
  const addSpeciesList = (text: string) => {
    const result = addSpeciesByName(family, text);
    setSpeciesListOpen(false);
    if (result.added.length > 0) updateFamily(result.family);
    const message = [
      `Added ${countOf(result.added.length, "species", "species")}.`,
    ];
    if (result.skipped.length > 0) {
      message.push(
        `Skipped ${result.skipped.length} that ${result.skipped.length === 1 ? "is" : "are"} already in the family: ${result.skipped.join(", ")}.`,
      );
    }
    onSuccess?.(message.join(" "));
  };

  const handleSpeciesRowUpdate = (updatedSpecies: Species) => {
    updateFamily(applySpeciesRowUpdate(family, updatedSpecies));
    return updatedSpecies;
  };

  const createSpecies = () => {
    const frontendId: UUID = generateID();
    const species: Species = {
      description: "",
      id: frontendId,
      name: "",
    };
    setSelectedSpecies(species);
    setSpeciesEditorOpen(true);
  };
  const importSpecies = () => {
    importCSV(SpeciesTypeMap, family)
      .then((data) => {
        updateFamily(applySpeciesRowUpdate(family, ...data));
      })
      .catch((err) => {
        onError?.(
          `The import failed. ${err instanceof Error ? err.message : String(err)}`,
        );
      });
  };
  const exportSpecies = () => {
    exportCSV(
      SpeciesTypeMap,
      family.species,
      `${family.name.replace(/[^a-zA-Z]/g, "_")}_species`,
    );
  };

  const removeSpecies = (speciesIds: Array<UUID>) => {
    const ids = new Set<string>(speciesIds);
    updateFamily({
      ...removeSpeciesFromAllGroups(family, speciesIds),
      species: family.species.filter((element) => !ids.has(element.id)),
      // Strip every reference to the removed species so the graph stays valid.
      phases: family.phases.map((phase) => ({
        ...phase,
        speciesIds: phase.speciesIds.filter((sid) => !ids.has(sid)),
        diffusionCoefficients: Object.fromEntries(
          Object.entries(phase.diffusionCoefficients ?? {}).filter(
            ([sid]) => !ids.has(sid),
          ),
        ),
        densities: Object.fromEntries(
          Object.entries(phase.densities ?? {}).filter(
            ([sid]) => !ids.has(sid),
          ),
        ),
      })),
      mechanisms: family.mechanisms.map((mechanism) => ({
        ...mechanism,
        speciesIds: mechanism.speciesIds.filter((sid) => !ids.has(sid)),
      })),
      reactions: family.reactions.map((reaction) => ({
        ...reaction,
        reactants: reaction.reactants.filter((r) => !ids.has(r.speciesId)),
        products: reaction.products.filter((p) => !ids.has(p.speciesId)),
        gasPhaseSpeciesId:
          reaction.gasPhaseSpeciesId && ids.has(reaction.gasPhaseSpeciesId)
            ? undefined
            : reaction.gasPhaseSpeciesId,
      })),
      isModified: true,
    });
  };

  /**
   * Tells the user what the deletion of the species changes. A reaction that
   * uses a species loses it, so the message warns about those reactions.
   */
  const deleteMessage = (speciesIds: Array<UUID>) => {
    const ids = new Set<string>(speciesIds);
    const species = countOf(speciesIds.length, "species", "species");
    const reactions = family.reactions.filter(
      (reaction) =>
        reaction.reactants.some((r) => ids.has(r.speciesId)) ||
        reaction.products.some((p) => ids.has(p.speciesId)) ||
        (reaction.gasPhaseSpeciesId !== undefined &&
          ids.has(reaction.gasPhaseSpeciesId)),
    );
    if (reactions.length === 0) {
      return `This deletes ${species} from the family, its phases, and its mechanisms. No reaction uses ${speciesIds.length === 1 ? "it" : "them"}.`;
    }
    const shown = reactions
      .slice(0, DELETE_MESSAGE_REACTIONS)
      .map(
        (reaction) =>
          reaction.name ||
          formatEquation(
            reaction.reactants,
            reaction.products,
            family.species,
          ) ||
          "a reaction with no name",
      );
    const more = reactions.length - shown.length;
    const list =
      more > 0 ? `${shown.join(", ")}, and ${more} more` : shown.join(", ");
    return `Warning: ${countOf(reactions.length, "reaction uses", "reactions use")} ${speciesIds.length === 1 ? "this species" : "these species"} (${list}). This deletes ${species} from the family, its phases, its mechanisms, and these reactions. The reactions then have different reactants or products.`;
  };

  /**
   * Updates a given species or inserts it if it doesn't already exist in the list
   * @param species
   */
  const updateSpecies = (species: Species, groupIds?: Array<UUID>) => {
    const updated = applySpeciesRowUpdate(family, species);
    updateFamily(
      groupIds ? setGroupsOfSpecies(updated, species.id, groupIds) : updated,
    );
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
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
          Chemical Species
        </Typography>
        <Tooltip title="Chemical species are forms of a specific chemical entity. They can be named anything as long as it is clear what it represents. For example, a chemical species may be represented as either 'O3' or 'Ozone'.">
          <HelpOutlineIcon fontSize="small" />
        </Tooltip>
      </Box>
      <SpeciesTable
        issues={byItem}
        species={family.species}
        speciesGroups={family.speciesGroups ?? NO_GROUPS}
        selectionActions={
          readOnly && !canViewHistory
            ? undefined
            : (ids, clearSelection) => (
                <>
                  {!readOnly && (
                    <EditSelectedButton
                      testId="edit-species-button"
                      disabled={ids.length !== 1}
                      onClick={() => {
                        setSelectedSpecies(
                          family.species.find(
                            (element) => element.id === ids[0],
                          ),
                        );
                        setSpeciesEditorOpen(true);
                      }}
                    />
                  )}
                  {canViewHistory && (
                    <HistorySelectedButton
                      testId="history-species-button"
                      disabled={ids.length !== 1}
                      onClick={() => {
                        const sp = family.species.find(
                          (element) => element.id === ids[0],
                        );
                        if (sp) setHistorySpecies(sp);
                      }}
                    />
                  )}
                  {!readOnly && (
                    <>
                      <GroupMenuButton
                        label="Add to group"
                        testId="add-to-species-group-button"
                        groups={family.speciesGroups ?? []}
                        disabled={ids.length === 0}
                        emptyTitle="This family has no species groups. Add a group in the Groups section first."
                        onSelect={(groupId) => {
                          if (groupId) {
                            updateFamily(
                              addSpeciesToGroup(family, groupId, ids),
                            );
                          }
                        }}
                      />
                      <GroupMenuButton
                        label="Remove from group"
                        testId="remove-from-species-group-button"
                        groups={(family.speciesGroups ?? []).filter((group) =>
                          group.speciesIds.some((id) => ids.includes(id)),
                        )}
                        disabled={ids.length === 0}
                        emptyTitle="The selected species are not in a group."
                        onSelect={(groupId) => {
                          if (groupId) {
                            updateFamily(
                              removeSpeciesFromGroup(family, groupId, ids),
                            );
                          }
                        }}
                      />
                    </>
                  )}
                  {!readOnly && (
                    <DeleteSelectedButton
                      testId="delete-species-button"
                      disabled={ids.length === 0}
                      message={deleteMessage(ids)}
                      onDelete={() => {
                        removeSpecies(ids);
                        clearSelection();
                      }}
                    />
                  )}
                </>
              )
        }
        onRowUpdate={readOnly ? undefined : handleSpeciesRowUpdate}
        onAdd={readOnly ? undefined : createSpecies}
        onImport={readOnly ? undefined : importSpecies}
        onImportList={readOnly ? undefined : () => setSpeciesListOpen(true)}
        onExport={exportSpecies}
      />
      <SpeciesListModal
        open={speciesListOpen}
        onClose={() => setSpeciesListOpen(false)}
        onSubmit={addSpeciesList}
      />
      <SpeciesEditorModal
        open={speciesEditorOpen}
        onClose={() => {
          setSpeciesEditorOpen(false);
          setSelectedSpecies(undefined);
        }}
        onUpdate={updateSpecies}
        species={selectedSpecies}
        speciesGroups={family.speciesGroups ?? NO_GROUPS}
      />
      {historySpecies && (
        <EntityHistoryModal
          open={Boolean(historySpecies)}
          onClose={() => setHistorySpecies(null)}
          familyId={family.id}
          targetType="Species"
          targetId={historySpecies.id}
          targetName={historySpecies.name}
          family={family}
        />
      )}
    </Box>
  );
};
