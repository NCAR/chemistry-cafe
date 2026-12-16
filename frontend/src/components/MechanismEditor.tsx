import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import {
  Family,
  Mechanism,
  Phase,
  Reaction,
  VerifiedMechanismVersion,
} from "../types/chemistryModels";
import {
  addReactionsToMechanism,
  removeReactionsFromMechanism,
} from "../helpers/mechanismReactions";
import { StartFromTarget } from "../helpers/startFromVersion";
import { StartFromVersionMenu } from "./familyEditor/StartFromVersionMenu";
import {
  Box,
  Button,
  Chip,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import EditNoteIcon from "@mui/icons-material/EditNote";
import DeleteIcon from "@mui/icons-material/Delete";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import { bySpeciesName } from "./SelectSpeciesButton";
import { SpeciesTable } from "./familyEditor/SpeciesTable";
import { ReactionsTable } from "./familyEditor/ReactionsTable";
import { PhaseTable } from "./familyEditor/PhaseTable";
import { MechanismSearchModal } from "./modals/MechanismEditorSearchModal";
import { OtherPropertiesField } from "./OtherPropertiesField";
import { reactionToString } from "../helpers/stringify";
import { useFamilyValidation } from "./familyEditor/FamilyValidationContext";
import { ProblemCount } from "./familyEditor/IssueIndicators";
import {
  ExportMechanismButton,
  familyMechanismChoices,
} from "./ExportMechanismButton";
import { VerifiedVersionsList } from "./familyEditor/VerifiedVersionsList";
import {
  countItemsWithIssues,
  issuesByItem,
} from "../helpers/validationIssues";
import { DeleteSelectedButton } from "./familyEditor/SelectionButtons";
import { UUID } from "crypto";

export type MechanismEditorProps = {
  family: Family;
  mechanism: Mechanism;
  updateMechanism: (mechanism: Mechanism) => void;
  onUpdateFamily?: (family: Family) => void;
  navigateBack?: () => void;
  onDeleteMechanism?: (id: string) => void;
  /** Copies the mechanism into the family or into a new draft family. */
  onCopyMechanism?: (target: StartFromTarget) => void;
  /** Copies a verified version into the family or into a new draft family. */
  onStartFromVersion?: (
    version: VerifiedMechanismVersion,
    target: StartFromTarget,
  ) => void;
  readOnly?: boolean;
};

/**
 * Gives the items with the given IDs, in the order of the IDs. An ID without
 * an item gives no row, and an ID that repeats gives one row, because a table
 * needs one row for each ID.
 */
const itemsWithIds = <T extends { id: string }>(
  items: Array<T>,
  ids: Array<T["id"]>,
): Array<T> => {
  const byId = new Map<T["id"], T>(items.map((item) => [item.id, item]));
  return [...new Set(ids)].flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
};

/**
 * The panel of a tab with a table. It fills the height under the tabs, so the
 * table scrolls inside it and the page does not grow with the rows. The
 * minimum height of 0 lets the panel become smaller than its table.
 */
const tablePanelSx = {
  display: "flex",
  flexDirection: "column",
  flex: 1,
  minHeight: 0,
} as const;

export const MechanismEditor: React.FC<MechanismEditorProps> = ({
  family,
  mechanism,
  updateMechanism,
  onUpdateFamily,
  navigateBack,
  onDeleteMechanism,
  onStartFromVersion,
  onCopyMechanism,
  readOnly,
}) => {
  enum TabValue {
    Info,
    Species,
    Reactions,
    Phases,
    InitialConditions,
  }

  // The problems of this mechanism. They come from the saved family.
  const { issues } = useFamilyValidation();
  const mechanismIssues = useMemo(
    () => issues.filter((issue) => issue.mechanismId === mechanism.id),
    [issues, mechanism.id],
  );
  const issuesOfItems = useMemo(
    () => issuesByItem(mechanismIssues),
    [mechanismIssues],
  );
  const problemCounts = countItemsWithIssues(mechanismIssues);

  const [changesSaved, setChangesSaved] = useState<boolean>(true);
  const [selectedTab, setSelectedTab] = useState<TabValue>(TabValue.Info);
  const [modifiedMechanism, setModifiedMechanism] =
    useState<Mechanism>(mechanism);
  const [speciesOpen, setSpeciesOpen] = useState<boolean>(false);
  const [reactionsOpen, setReactionsOpen] = useState<boolean>(false);
  const [phasesOpen, setPhasesOpen] = useState<boolean>(false);

  const { isVerified, formattedDate } = useMemo(() => {
    const matchingVersion = family.verifiedVersions?.find(
      (v) =>
        (v.mechanismId === mechanism.id ||
          (mechanism.verified && v.sourceMechanismId === mechanism.id)) &&
        !v.isArchived &&
        !v.isDeprecated,
    );
    const verified =
      Boolean(mechanism.verified) ||
      Boolean(matchingVersion && mechanism.id === matchingVersion.mechanismId);
    const date = mechanism.verifiedDate || matchingVersion?.verifiedDate;
    const formatted = date
      ? new Date(
          date.includes("T") ? date : `${date}T00:00:00Z`,
        ).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        })
      : null;
    return { isVerified: verified, formattedDate: formatted };
  }, [
    mechanism.verified,
    mechanism.verifiedDate,
    mechanism.id,
    family.verifiedVersions,
  ]);

  useLayoutEffect(() => {
    setModifiedMechanism(mechanism);
    setChangesSaved(true);
  }, [mechanism]);

  // The rows of the tables: the family items that the mechanism contains.
  const mechanismSpecies = useMemo(
    () => itemsWithIds(family.species, modifiedMechanism.speciesIds),
    [family.species, modifiedMechanism.speciesIds],
  );
  const mechanismReactions = useMemo(
    () => itemsWithIds(family.reactions, modifiedMechanism.reactionIds),
    [family.reactions, modifiedMechanism.reactionIds],
  );
  const mechanismPhases = useMemo(
    () => itemsWithIds(family.phases, modifiedMechanism.phaseIds),
    [family.phases, modifiedMechanism.phaseIds],
  );

  // Sorts text in alphabetical order. Numbers in the text sort by value, so
  // "P2" comes before "P10". This is the same rule as bySpeciesName.
  const collator = useMemo(
    () => new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }),
    [],
  );
  const byText = useCallback(
    (a: string, b: string) => collator.compare(a, b),
    [collator],
  );

  // The choices of the add dialogs: the family items that the mechanism does
  // not contain yet. The species are in alphabetical order.
  const availableSpecies = useMemo(() => {
    const inMechanism = new Set<string>(modifiedMechanism.speciesIds);
    return family.species
      .filter((species) => !inMechanism.has(species.id))
      .sort(bySpeciesName);
  }, [family.species, modifiedMechanism.speciesIds]);

  const availableReactions = useMemo(() => {
    const inMechanism = new Set<string>(modifiedMechanism.reactionIds);
    const available = family.reactions.filter(
      (reaction) => !inMechanism.has(reaction.id),
    );
    // The sort compares each equation many times, so each equation is made
    // one time before the sort.
    const equations = new Map<string, string>(
      available.map((reaction) => [
        reaction.id,
        reactionToString(reaction, family.species),
      ]),
    );
    return available.sort((a: Reaction, b: Reaction) =>
      byText(equations.get(a.id) ?? "", equations.get(b.id) ?? ""),
    );
  }, [family.reactions, family.species, modifiedMechanism.reactionIds, byText]);

  const availablePhases = useMemo(() => {
    const inMechanism = new Set<string>(modifiedMechanism.phaseIds);
    return family.phases
      .filter((phase) => !inMechanism.has(phase.id))
      .sort((a: Phase, b: Phase) => byText(a.name, b.name));
  }, [family.phases, modifiedMechanism.phaseIds, byText]);

  const changeMechanismProperties = (properties: Partial<Mechanism>) => {
    setModifiedMechanism({
      ...modifiedMechanism,
      ...properties,
    });
    setChangesSaved(false);
  };

  const handleSave = () => {
    updateMechanism(modifiedMechanism);
    setModifiedMechanism({
      ...modifiedMechanism,
    });
  };

  const removeSpeciesFromMechanism = (speciesIds: Array<UUID>) => {
    const idsToRemove = new Set(speciesIds);

    // Find reactions that use any of the selected species.
    const reactionIdsToRemove = new Set(
      family.reactions
        .filter(
          (reaction) =>
            reaction.reactants.some((r) => idsToRemove.has(r.speciesId)) ||
            reaction.products.some((p) => idsToRemove.has(p.speciesId)) ||
            (reaction.gasPhaseSpeciesId !== undefined &&
              idsToRemove.has(reaction.gasPhaseSpeciesId)),
        )
        .map((reaction) => reaction.id),
    );

    changeMechanismProperties({
      speciesIds: modifiedMechanism.speciesIds.filter(
        (id) => !idsToRemove.has(id),
      ),
      reactionIds: modifiedMechanism.reactionIds.filter(
        (id) => !reactionIdsToRemove.has(id),
      ),
      // The phases stay. Most species are in the gas phase, so a removed
      // species must not take that phase out of the mechanism.
    });
  };

  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        minHeight: 0,
        flex: 1,
        display: "flex",
        flexDirection: "column",
      }}
      component="section"
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
          mb: 1,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {navigateBack && (
            <Button
              color="primary"
              aria-label="Back to mechanism list"
              startIcon={<ArrowBackIcon />}
              onClick={navigateBack}
              size="small"
            >
              Back
            </Button>
          )}
          {!readOnly && (
            <Button
              color="success"
              aria-label="Apply mechanism changes"
              startIcon={<EditNoteIcon />}
              onClick={handleSave}
              disabled={changesSaved}
              variant="contained"
              size="small"
            >
              Apply Changes
            </Button>
          )}
          <ExportMechanismButton
            choices={familyMechanismChoices(family, modifiedMechanism)}
            initialChoiceId={modifiedMechanism.id}
          />
          <Button
            size="small"
            variant="outlined"
            startIcon={<CompareArrowsIcon />}
            data-testid="compare-mechanism-button"
            onClick={() => {
              // A frozen mechanism of a verified version opens as that version.
              const version = family.verifiedVersions?.find(
                (v) => v.mechanismId === mechanism.id,
              );
              const query = new URLSearchParams({
                family: family.id,
                a: mechanism.id,
                ...(version ? { aVersion: version.familyVersionId } : {}),
              });
              window.location.assign(`/compare?${query.toString()}`);
            }}
          >
            Compare
          </Button>
          {onCopyMechanism && (
            <StartFromVersionMenu
              label="Copy mechanism"
              variant="outlined"
              canAddToFamily={!readOnly}
              onSelect={onCopyMechanism}
            />
          )}
        </Box>
        {onDeleteMechanism && !readOnly && (
          <Button
            color="error"
            startIcon={<DeleteIcon />}
            onClick={() => onDeleteMechanism(mechanism.id)}
            size="small"
          >
            Delete Mechanism
          </Button>
        )}
      </Box>
      <Tabs value={selectedTab} onChange={(_, value) => setSelectedTab(value)}>
        <Tab data-testid="mechanism-tab" value={TabValue.Info} label={"Info"} />
        <Tab
          data-testid="mechanism-tab"
          value={TabValue.Reactions}
          label={
            <span>
              Reactions
              <ProblemCount count={problemCounts.reaction} />
            </span>
          }
        />
        <Tab
          data-testid="mechanism-tab"
          value={TabValue.Species}
          label={
            <span>
              Species
              <ProblemCount count={problemCounts.species} />
            </span>
          }
        />
        <Tab
          data-testid="mechanism-tab"
          value={TabValue.Phases}
          label={
            <span>
              Phases
              <ProblemCount count={problemCounts.phase} />
            </span>
          }
        />
      </Tabs>
      {selectedTab === TabValue.Info && (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
            rowGap: "1em",
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              flexWrap: "wrap",
            }}
          >
            <Typography color="textPrimary" variant="h5">
              {mechanism.name || "<No Name>"} Info
            </Typography>
            {isVerified && (
              <Chip
                data-testid="mechanism-verified-chip"
                size="small"
                color="success"
                variant="outlined"
                label={formattedDate ? `Verified ${formattedDate}` : "Verified"}
              />
            )}
          </Box>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              height: "100%",
              rowGap: "0.8em",
              maxWidth: "50%",
            }}
          >
            <TextField
              id="edit-mechanism-name"
              label="Name"
              disabled={readOnly}
              value={modifiedMechanism.name ?? ""}
              onChange={(event) => {
                changeMechanismProperties({
                  name: event.target.value,
                });
              }}
            />
            <TextField
              id="edit-mechanism-description"
              label="Description"
              disabled={readOnly}
              value={modifiedMechanism.description ?? ""}
              multiline
              minRows={3}
              maxRows={6}
              onChange={(event) => {
                changeMechanismProperties({
                  description: event.target.value,
                });
              }}
            />
            <OtherPropertiesField
              noun="mechanism"
              item="mechanism"
              readOnly={readOnly}
              properties={modifiedMechanism.otherProperties}
              onChange={(otherProperties) =>
                changeMechanismProperties({ otherProperties })
              }
            />
          </Box>
          <VerifiedVersionsList
            family={family}
            mechanism={modifiedMechanism}
            onUpdateFamily={onUpdateFamily}
            onStartFromVersion={onStartFromVersion}
            readOnly={readOnly}
          />
        </Box>
      )}
      {selectedTab === TabValue.Species && (
        <Box sx={tablePanelSx}>
          <Typography color="textPrimary" variant="h5">
            {mechanism.name || "<No Name>"} Species
          </Typography>
          <Typography color="textSecondary" variant="body2">
            The species come from the reactions. Add a species here only when no
            reaction uses it, for example a tracer.
          </Typography>
          <SpeciesTable
            issues={issuesOfItems}
            species={mechanismSpecies}
            selectionActions={
              readOnly
                ? undefined
                : (ids, clearSelection) => (
                    <DeleteSelectedButton
                      testId="remove-species-button"
                      label="Remove"
                      disabled={ids.length === 0}
                      // The species go at once, with the reactions that use
                      // them. The family keeps them.
                      onDelete={() => {
                        removeSpeciesFromMechanism(ids);
                        clearSelection();
                      }}
                    />
                  )
            }
            onAdd={readOnly ? undefined : () => setSpeciesOpen(true)}
          />
          <MechanismSearchModal
            open={speciesOpen}
            noun="Species"
            items={availableSpecies}
            onClose={() => setSpeciesOpen(false)}
            onSubmit={(ids) => {
              setSpeciesOpen(false);
              changeMechanismProperties({
                speciesIds: [...ids, ...modifiedMechanism.speciesIds],
              });
            }}
          />
        </Box>
      )}
      {selectedTab === TabValue.Reactions && (
        <Box sx={tablePanelSx}>
          <Typography color="textPrimary" variant="h5">
            {mechanism.name || "<No Name>"} Reactions
          </Typography>
          <ReactionsTable
            issues={issuesOfItems}
            reactions={mechanismReactions}
            phases={family.phases}
            species={family.species}
            selectionActions={
              readOnly
                ? undefined
                : (ids, clearSelection) => (
                    <DeleteSelectedButton
                      testId="remove-reactions-button"
                      label="Remove"
                      disabled={ids.length === 0}
                      // The reactions go at once, with no question.
                      onDelete={() => {
                        changeMechanismProperties(
                          removeReactionsFromMechanism(
                            modifiedMechanism,
                            family,
                            ids,
                          ),
                        );
                        clearSelection();
                      }}
                    />
                  )
            }
            onAdd={readOnly ? undefined : () => setReactionsOpen(true)}
          />
          <MechanismSearchModal
            open={reactionsOpen}
            noun="Reactions"
            items={availableReactions}
            // A reaction usually has no name, so the list shows its equation.
            getLabel={(reaction) => reactionToString(reaction, family.species)}
            minItemWidth="320px"
            onClose={() => setReactionsOpen(false)}
            onSubmit={(ids) => {
              setReactionsOpen(false);
              // A reaction brings its species and its phase.
              changeMechanismProperties(
                addReactionsToMechanism(modifiedMechanism, family, ids),
              );
            }}
          />
        </Box>
      )}
      {selectedTab === TabValue.Phases && (
        <Box sx={tablePanelSx}>
          <Typography color="textPrimary" variant="h5">
            {mechanism.name || "<No Name>"} Phases
          </Typography>
          <PhaseTable
            issues={issuesOfItems}
            phases={mechanismPhases}
            species={family.species}
            selectionActions={
              readOnly
                ? undefined
                : (ids, clearSelection) => (
                    <DeleteSelectedButton
                      testId="remove-phases-button"
                      label="Remove"
                      disabled={ids.length === 0}
                      // The phases go at once. The family keeps them.
                      onDelete={() => {
                        const idsToRemove = new Set(ids);
                        changeMechanismProperties({
                          phaseIds: modifiedMechanism.phaseIds.filter(
                            (phaseId) => !idsToRemove.has(phaseId),
                          ),
                        });
                        clearSelection();
                      }}
                    />
                  )
            }
            onAdd={readOnly ? undefined : () => setPhasesOpen(true)}
          />
          <MechanismSearchModal
            open={phasesOpen}
            noun="Phases"
            items={availablePhases}
            onClose={() => setPhasesOpen(false)}
            onSubmit={(ids) => {
              setPhasesOpen(false);
              changeMechanismProperties({
                phaseIds: [...ids, ...modifiedMechanism.phaseIds],
              });
            }}
          />
        </Box>
      )}
    </Box>
  );
};
