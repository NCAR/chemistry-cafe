import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Header, Footer } from "../components/HeaderFooter";
import "../styles/FamilyEditor.css";
import {
  Alert,
  alpha,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControlLabel,
  Paper,
  Snackbar,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import LockIcon from "@mui/icons-material/Lock";
import {
  Family,
  Mechanism,
  VerifiedMechanismVersion,
} from "../types/chemistryModels";
import { ConfirmActionModal } from "../components/modals/ConfirmActionModal";
import { MechanismCreationModal } from "../components/modals/MechanismCreationModal";
import { ValidationErrorsModal } from "../components/modals/ValidationErrorsModal";
import { UUID } from "crypto";
import {
  getAllFamilies,
  getFamily,
  getFamilyVersion,
} from "../API/API_GetMethods";
import { deleteFamily } from "../API/API_DeleteMethods";
import {
  apiToFrontendFamily,
  saveFamilyChanges,
  uploadFamily,
} from "../helpers/backendInteractions";
import { useAuth } from "../components/AuthContext";
import {
  addFamilyLocally,
  addUploadedFamilyIdLocally,
  cloneFamily,
  removeFamilyLocally,
  forgetEditorFamily,
  saveFamilyLocally,
} from "../helpers/localFamilies";
import { GeneralInfoView } from "../components/familyEditor/GeneralInfoView";
import { MechanismsView } from "../components/familyEditor/MechanismsView";
import { MechanismTable } from "../components/familyEditor/MechanismTable";
import { MechanismEditor } from "../components/MechanismEditor";
import { PhaseView } from "../components/familyEditor/PhaseView";
import { GroupsView } from "../components/familyEditor/GroupsView";
import { ReactionsView } from "../components/familyEditor/ReactionsView";
import { SpeciesView } from "../components/familyEditor/SpeciesView";
import { ContributorsView } from "../components/familyEditor/ContributorsView";
import { HistoryView } from "../components/familyEditor/HistoryView";
import { ImportExportMenu } from "../components/familyEditor/ImportExportMenu";
import {
  ImportConflictMode,
  mergeMechanismIntoFamily,
} from "../helpers/mechanismImport";
import { takePendingImport } from "../helpers/pendingImport";
import { defaultPhaseOf } from "../helpers/phaseDefaults";
import {
  addVersionToFamily,
  duplicateMechanism,
  savePendingStartFrom,
  startFromMessage,
  StartFromTarget,
  takePendingStartFrom,
  mechanismDraft,
} from "../helpers/startFromVersion";
import { StartFromVersionMenu } from "../components/familyEditor/StartFromVersionMenu";
import {
  EditorSection,
  FamilyValidationProvider,
  useFamilyIssues,
} from "../components/familyEditor/FamilyValidationContext";
import { ProblemCount } from "../components/familyEditor/IssueIndicators";
import {
  countItemsWithIssues,
  validateFamily,
  ValidationIssue,
} from "../helpers/validationIssues";

export type ActiveView =
  | { type: "general" }
  | { type: "reactions" }
  | { type: "species" }
  | { type: "phases" }
  | { type: "groups" }
  | { type: "history" }
  | { type: "mechanisms" }
  | { type: "mechanism"; mechanismId: UUID };

const FamilyEditor = () => {
  const { familyId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState<boolean>(true);
  const [family, setFamily] = useState<Family | null>(null);
  const [originalFamily, setOriginalFamily] = useState<Family | null>(null);
  const [saveNote, setSaveNote] = useState<string>("");

  const [selectedView, setSelectedView] = useState<ActiveView>({
    type: "general",
  });

  // In-page feedback messages (no alert())
  const [inPageError, setInPageError] = useState<string | null>(null);
  const [inPageSuccess, setInPageSuccess] = useState<string | null>(null);
  // An error from an action in a view, for example a failed import.
  const [snackbarError, setSnackbarError] = useState<string | null>(null);

  // Modals state
  const [mechanismCreationModalOpen, setMechanismCreationModalOpen] =
    useState<boolean>(false);
  const [openPublishModal, setOpenPublishModal] = useState<boolean>(false);
  // A new family from an import, while the user confirms to leave the edits.
  const [importedFamilyToOpen, setImportedFamilyToOpen] =
    useState<Family | null>(null);
  const [validationErrors, setValidationErrors] = useState<ValidationIssue[]>(
    [],
  );

  // Query parameters
  const searchParams = new URLSearchParams(location.search);
  const versionIdParam = searchParams.get("versionId");
  const returnToParam = searchParams.get("returnTo");
  const isVersionSnapshot = Boolean(versionIdParam);

  // Permissions
  const isOwner = Boolean(user?.id && family?.owner?.id === user.id);
  const isAdmin = user?.role?.toLowerCase() === "admin";
  const isContributor = Boolean(
    user?.id && family?.contributorIds?.includes(user.id as UUID),
  );
  const isDraft = !family?.isInDatabase;
  const isArchivedFamily = Boolean(family?.isInDatabase && family.isArchived);
  const canEdit =
    !isVersionSnapshot &&
    !isArchivedFamily &&
    (isDraft || isOwner || isAdmin || isContributor);
  const canViewHistory =
    Boolean(family?.isInDatabase) && (isOwner || isContributor || isAdmin);
  const canChangeVisibility =
    canEdit && Boolean(family?.isInDatabase) && (isOwner || isAdmin);

  const editorMode = family ? (canEdit ? "editing" : "viewing") : undefined;

  // Load target family based on URL parameters or local storage
  const loadFamilyFromSource = useCallback(async () => {
    setLoading(true);
    setInPageError(null);

    const params = new URLSearchParams(location.search);
    const queryId = params.get("id");
    const queryVersionId = params.get("versionId");
    const queryMechanismId = params.get("mechanismId");
    const selectedEditorFamilyId = localStorage.getItem(
      "selectedEditorFamilyId",
    );
    const targetIdentifier = queryId || familyId || selectedEditorFamilyId;

    const selectMechanismIfStored = (fam: Family) => {
      const targetMechId =
        queryMechanismId || localStorage.getItem("selectedEditorMechanismId");
      if (targetMechId && fam.mechanisms) {
        let match = fam.mechanisms.find(
          (m) =>
            m.id === targetMechId ||
            (m.sourceObjectId && m.sourceObjectId === targetMechId),
        );
        if (!match && fam.verifiedVersions) {
          const vMatch = fam.verifiedVersions.find(
            (v) =>
              v.mechanismId === targetMechId ||
              v.sourceMechanismId === targetMechId,
          );
          if (vMatch) {
            match = fam.mechanisms.find(
              (m) =>
                m.id === vMatch.sourceMechanismId ||
                m.id === vMatch.mechanismId ||
                (m.sourceObjectId &&
                  (m.sourceObjectId === vMatch.sourceMechanismId ||
                    m.sourceObjectId === vMatch.mechanismId)),
            );
          }
        }
        if (match) {
          localStorage.setItem("selectedEditorMechanismId", match.id);
          setSelectedView({ type: "mechanism", mechanismId: match.id });
          return;
        }
      }
      if (fam.mechanisms && fam.mechanisms.length > 0 && queryVersionId) {
        setSelectedView({
          type: "mechanism",
          mechanismId: fam.mechanisms[0].id,
        });
        return;
      }
      // If we are currently in mechanism view, but the selected mechanism is missing from this family:
      if (selectedView.type === "mechanism" && fam.mechanisms) {
        const stillExists = fam.mechanisms.some(
          (m) => m.id === selectedView.mechanismId,
        );
        if (!stillExists) {
          if (fam.mechanisms.length > 0) {
            setSelectedView({
              type: "mechanism",
              mechanismId: fam.mechanisms[0].id,
            });
          } else {
            setSelectedView({ type: "general" });
          }
        }
      }
    };

    // If viewing a frozen version snapshot
    if (targetIdentifier && queryVersionId) {
      try {
        const apiFam = await getFamilyVersion(
          targetIdentifier as UUID,
          queryVersionId as UUID,
        );
        if (apiFam) {
          const frontFam = apiToFrontendFamily(apiFam);
          setFamily(frontFam);
          setOriginalFamily(structuredClone(frontFam));
          selectMechanismIfStored(frontFam);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error("Direct fetch of family version failed:", err);
      }
    }

    const localFamilies: Family[] = JSON.parse(
      localStorage.getItem("localFamilies") || "[]",
    );

    // 1. If target matches a local draft
    if (targetIdentifier) {
      const draftMatch = localFamilies.find((f) => f.id === targetIdentifier);
      if (draftMatch) {
        setFamily(draftMatch);
        setOriginalFamily(structuredClone(draftMatch));
        selectMechanismIfStored(draftMatch);
        setLoading(false);
        return;
      }
    }

    // 2. If targetIdentifier is a valid UUID, attempt direct getFamily
    const isUuid =
      targetIdentifier &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        targetIdentifier,
      );
    if (isUuid) {
      try {
        const apiFam = await getFamily(targetIdentifier as UUID);
        if (apiFam) {
          const frontFam = apiToFrontendFamily(apiFam);
          setFamily(frontFam);
          setOriginalFamily(structuredClone(frontFam));
          selectMechanismIfStored(frontFam);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error("Direct fetch by UUID failed:", err);
      }
    }

    // 3. Fallback: Query all families
    try {
      const allDbFamilies = await getAllFamilies("?expand=true");
      if (targetIdentifier) {
        const match = allDbFamilies.find((f) => f.id === targetIdentifier);
        if (match) {
          const frontFam = apiToFrontendFamily(match);
          setFamily(frontFam);
          setOriginalFamily(structuredClone(frontFam));
          selectMechanismIfStored(frontFam);
          setLoading(false);
          return;
        }
      }

      // If no identifier specified, pick first local draft or first uploaded family
      if (!targetIdentifier) {
        if (localFamilies.length > 0) {
          setFamily(localFamilies[0]);
          setOriginalFamily(structuredClone(localFamilies[0]));
          selectMechanismIfStored(localFamilies[0]);
          setLoading(false);
          return;
        }

        const uploadedFamilyIds: string[] = JSON.parse(
          localStorage.getItem("uploadedFamilyIds") || "[]",
        );
        if (uploadedFamilyIds.length > 0) {
          try {
            const apiFam = await getFamily(uploadedFamilyIds[0] as UUID);
            if (apiFam) {
              const frontFam = apiToFrontendFamily(apiFam);
              setFamily(frontFam);
              setOriginalFamily(structuredClone(frontFam));
              selectMechanismIfStored(frontFam);
              setLoading(false);
              return;
            }
          } catch (e) {
            console.error(e);
          }
        }

        if (allDbFamilies.length > 0) {
          const frontFam = apiToFrontendFamily(allDbFamilies[0]);
          setFamily(frontFam);
          setOriginalFamily(structuredClone(frontFam));
          selectMechanismIfStored(frontFam);
          setLoading(false);
          return;
        }
      }
    } catch (err) {
      console.error("Failed to query families:", err);
    }

    // Default: local draft if exists, else null
    if (localFamilies.length > 0) {
      setFamily(localFamilies[0]);
      setOriginalFamily(structuredClone(localFamilies[0]));
      selectMechanismIfStored(localFamilies[0]);
    } else {
      setFamily(null);
      setOriginalFamily(null);
    }
    setLoading(false);
  }, [familyId, location.search]);

  useEffect(() => {
    if (family) {
      localStorage.setItem(
        "activeEditorFamily",
        JSON.stringify({
          id: family.id,
          name: family.name,
          mode: canEdit ? "editing" : "viewing",
        }),
      );
    } else {
      localStorage.removeItem("activeEditorFamily");
    }
  }, [family, canEdit]);

  useEffect(() => {
    loadFamilyFromSource();
  }, [loadFamilyFromSource]);

  // Window unload confirmation when unsaved changes exist on database families
  useEffect(() => {
    if (family?.isInDatabase && family?.isModified) {
      window.onbeforeunload = () => true;
    } else {
      window.onbeforeunload = null;
    }
    return () => {
      window.onbeforeunload = null;
    };
  }, [family?.isInDatabase, family?.isModified]);

  // Family update handler from subviews
  const updateFamily = (updated: Family) => {
    if (!updated.isInDatabase) {
      saveFamilyLocally(updated);
      setFamily(updated);
    } else {
      const isModified = true;
      const modifiedFamily = {
        ...updated,
        isModified,
      };
      setFamily(modifiedFamily);
    }
  };

  // Sync server-persisted verification updates without marking the family as having unsaved local edits
  const syncVerifiedVersionsFromServer = (updated: Family) => {
    setFamily({
      ...updated,
      isModified: family?.isModified ?? false,
    });
    if (originalFamily) {
      setOriginalFamily({
        ...structuredClone(originalFamily),
        verifiedVersions: structuredClone(updated.verifiedVersions),
        mechanisms: originalFamily.mechanisms.map((origMech) => {
          const updatedMech = updated.mechanisms?.find(
            (m) => m.id === origMech.id,
          );
          return updatedMech
            ? {
                ...origMech,
                verified: updatedMech.verified,
                verifiedDate: updatedMech.verifiedDate,
                verifiedBy: updatedMech.verifiedBy,
              }
            : origMech;
        }),
      });
    }
  };

  // Discard changes: revert back to original pristine copy
  const handleDiscardChanges = () => {
    if (originalFamily) {
      setFamily(structuredClone(originalFamily));
      setSaveNote("");
      setInPageSuccess("Changes discarded.");
    }
  };

  // Save changes for current family
  const handleSaveChanges = async (): Promise<Family | null> => {
    if (!family) return null;
    setLoading(true);
    setInPageError(null);
    try {
      if (family.isInDatabase) {
        const saved = await saveFamilyChanges(family, saveNote);
        setFamily(saved);
        setOriginalFamily(structuredClone(saved));
        setSaveNote("");
        setInPageSuccess("Changes saved successfully.");
        return saved;
      } else {
        const updatedDraft = { ...family, isModified: false };
        saveFamilyLocally(updatedDraft);
        setFamily(updatedDraft);
        setOriginalFamily(structuredClone(updatedDraft));
        setSaveNote("");
        setInPageSuccess("Draft saved in browser.");
        return updatedDraft;
      }
    } catch (err) {
      console.error(err);
      setInPageError(
        err instanceof Error
          ? err.message
          : "An error occurred while saving family.",
      );
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Edit a copy one-click action
  const handleEditCopy = async () => {
    if (!family) return;
    setLoading(true);
    setInPageError(null);
    try {
      const copy = cloneFamily(family);
      if (user) {
        // Signed in user: save copy as private family in database
        const uploaded = await uploadFamily(copy, user);
        addUploadedFamilyIdLocally(uploaded.id);
        localStorage.setItem("selectedEditorFamilyId", uploaded.id);
        setFamily(uploaded);
        setOriginalFamily(structuredClone(uploaded));
        setSelectedView({ type: "general" });
        setInPageSuccess(`Created private copy "${uploaded.name}".`);
      } else {
        // Guest: save copy as draft in browser
        addFamilyLocally(copy);
        localStorage.setItem("selectedEditorFamilyId", copy.id);
        setFamily(copy);
        setOriginalFamily(structuredClone(copy));
        setSelectedView({ type: "general" });
        setInPageSuccess(`Created browser draft copy "${copy.name}".`);
      }
    } catch (err) {
      console.error(err);
      setInPageError(
        err instanceof Error
          ? err.message
          : "Failed to create a copy of this family.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Save guest draft to signed-in account
  const handleUploadClick = () => {
    if (!user) {
      setInPageError(
        "Sign in or create an account to save a family to your account.",
      );
      return;
    }
    setOpenPublishModal(true);
  };

  const handleSaveDraftToAccount = async () => {
    if (!user || !family) return;
    setLoading(true);
    setInPageError(null);
    try {
      const uploaded = await uploadFamily(family, user);
      removeFamilyLocally(family);
      addUploadedFamilyIdLocally(uploaded.id);
      localStorage.setItem("selectedEditorFamilyId", uploaded.id);
      setFamily(uploaded);
      setOriginalFamily(structuredClone(uploaded));
      setInPageSuccess(`Saved "${uploaded.name}" to your account.`);
    } catch (err) {
      console.error(err);
      setInPageError(
        err instanceof Error
          ? err.message
          : "Failed to save draft to your account.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Toggle Public / Private switch
  const handleTogglePublicSwitch = async () => {
    if (!family || family.isModified) return;

    if (!family.isPublic) {
      // Validate all mechanisms before making public
      const issues = await validateFamily(family);
      if (issues.length > 0) {
        setValidationErrors(issues);
        return;
      }
      await makeFamilyPublic();
    } else {
      // Toggle to private
      setLoading(true);
      try {
        const saved = await saveFamilyChanges({
          ...family,
          isPublic: false,
          isModified: true,
        });
        setFamily(saved);
        setOriginalFamily(structuredClone(saved));
        setInPageSuccess(`"${saved.name}" is now private.`);
      } catch (err) {
        console.error(err);
        setInPageError(
          err instanceof Error ? err.message : "Failed to update visibility.",
        );
      } finally {
        setLoading(false);
      }
    }
  };

  const makeFamilyPublic = async () => {
    if (!family) return;
    setLoading(true);
    try {
      const saved = await saveFamilyChanges({
        ...family,
        isPublic: true,
        isModified: true,
      });
      setFamily(saved);
      setOriginalFamily(structuredClone(saved));
      setInPageSuccess(`"${saved.name}" is now public.`);
    } catch (err) {
      console.error(err);
      setInPageError(
        err instanceof Error ? err.message : "Failed to make family public.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Delete family
  const confirmDeleteFamily = async () => {
    if (!family) return;
    setLoading(true);
    try {
      if (family.isInDatabase) {
        await deleteFamily(family.id);
      }
      removeFamilyLocally(family);
      // The editor closes before its effect can forget the family, so the
      // header would still show the name.
      forgetEditorFamily(family.id);
      setInPageSuccess(`Deleted family "${family.name}".`);
      setFamily(null);
      setOriginalFamily(null);
      navigate("/");
    } catch (err) {
      console.error(err);
      setInPageError(
        err instanceof Error ? err.message : "Failed to delete family.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Mechanism management inside the family
  const handleCreateMechanism = (newMech: Mechanism) => {
    if (!family) return;
    // A new mechanism starts with the gas phase.
    const phase = defaultPhaseOf(family);
    const mechWithFamilyId: Mechanism = {
      ...newMech,
      familyId: family.id,
      phaseIds:
        newMech.phaseIds.length === 0 && phase ? [phase.id] : newMech.phaseIds,
    };
    updateFamily({
      ...family,
      mechanisms: [mechWithFamilyId, ...family.mechanisms],
    });
    setMechanismCreationModalOpen(false);
    setSelectedView({
      type: "mechanism",
      mechanismId: mechWithFamilyId.id as UUID,
    });
  };

  // Adds a mechanism from a file to this family, as an unsaved change.
  const handleImportMechanism = (
    imported: Family,
    mode: ImportConflictMode,
  ) => {
    if (!family) return;
    const merged = mergeMechanismIntoFamily(family, imported, mode);
    updateFamily(merged.family);
    setSelectedView({ type: "mechanism", mechanismId: merged.mechanismId });
  };

  // Adds the mechanism of a verified version to this family, as an unsaved
  // change.
  const addFrozenMechanism = (
    frozen: Family,
    frozenMechanismId: UUID,
    versionName: string,
  ) => {
    if (!family) return;
    const result = addVersionToFamily(
      family,
      frozen,
      frozenMechanismId,
      versionName,
    );
    updateFamily(result.family);
    localStorage.setItem("selectedEditorMechanismId", result.mechanismId);
    setSelectedView({ type: "mechanism", mechanismId: result.mechanismId });
    const name =
      result.family.mechanisms.find((m) => m.id === result.mechanismId)?.name ??
      versionName;
    setInPageSuccess(startFromMessage(name, result.added));
  };

  // Opens a new draft family with only the mechanism of a verified version.
  const openMechanismDraft = (
    frozen: Family,
    frozenMechanismId: UUID,
    versionName: string,
  ) => {
    const draft = mechanismDraft(frozen, frozenMechanismId, versionName);
    addFamilyLocally(draft);
    addUploadedFamilyIdLocally(draft.id);
    localStorage.setItem("selectedEditorFamilyId", draft.id);
    localStorage.setItem("selectedEditorMechanismId", draft.mechanisms[0].id);
    navigate(`/editor?id=${draft.id}`);
  };

  // "Copy mechanism" of a mechanism of this family. The copy uses the applied
  // mechanism, not the changes that are not applied yet.
  const handleCopyMechanism = (mechanismId: UUID, target: StartFromTarget) => {
    if (!family) return;
    const mechanism = family.mechanisms.find((m) => m.id === mechanismId);
    if (!mechanism) return;
    if (target === "new") {
      openMechanismDraft(family, mechanism.id, mechanism.name);
      return;
    }
    const result = duplicateMechanism(family, mechanism.id);
    updateFamily(result.family);
    localStorage.setItem("selectedEditorMechanismId", result.mechanismId);
    setSelectedView({ type: "mechanism", mechanismId: result.mechanismId });
    const name = result.family.mechanisms[0].name;
    setInPageSuccess(`Added the mechanism "${name}".`);
  };

  // "Start from this version" in the verified versions list of a mechanism.
  const handleStartFromVersion = async (
    version: VerifiedMechanismVersion,
    target: StartFromTarget,
  ) => {
    if (!family) return;
    try {
      const frozen = apiToFrontendFamily(
        await getFamilyVersion(family.id, version.familyVersionId),
      );
      if (target === "family") {
        addFrozenMechanism(frozen, version.mechanismId, version.name);
      } else {
        openMechanismDraft(frozen, version.mechanismId, version.name);
      }
    } catch (err) {
      console.error(err);
      setInPageError(
        err instanceof Error
          ? err.message
          : "The verified version could not be copied.",
      );
    }
  };

  // "Start from this version" on the page of a verified version. The page
  // shows the frozen family, so a copy into the family opens the live family
  // first.
  const handleStartFromSnapshot = (target: StartFromTarget) => {
    if (!family) return;
    const frozenMechanismId = (searchParams.get("mechanismId") ??
      (selectedView.type === "mechanism"
        ? selectedView.mechanismId
        : family.mechanisms[0]?.id)) as UUID | undefined;
    const frozenMechanism = family.mechanisms.find(
      (m) => m.id === frozenMechanismId,
    );
    if (!frozenMechanism) {
      setInPageError("Select the verified mechanism first.");
      return;
    }
    if (target === "new") {
      openMechanismDraft(family, frozenMechanism.id, frozenMechanism.name);
      return;
    }
    savePendingStartFrom({
      familyId: family.id,
      frozen: family,
      frozenMechanismId: frozenMechanism.id,
      versionName: frozenMechanism.name,
    });
    navigate(`/editor?id=${family.id}`);
  };

  // Opens a new family that the import made, as a local draft.
  const goToImportedFamily = (imported: Family) => {
    addFamilyLocally(imported);
    localStorage.setItem("selectedEditorFamilyId", imported.id);
    localStorage.removeItem("selectedEditorMechanismId");
    navigate(`/editor?id=${imported.id}`);
  };

  // A database family keeps its edits only until the user saves or leaves, so
  // the user must confirm before the editor opens the new family.
  const openImportedFamily = (imported: Family) => {
    if (family?.isInDatabase && family.isModified) {
      setImportedFamilyToOpen(imported);
    } else {
      goToImportedFamily(imported);
    }
  };

  // Adds a mechanism that the Browse page imported into this family.
  useEffect(() => {
    if (loading || !family || !canEdit) return;
    const pending = takePendingImport(family.id);
    if (pending) handleImportMechanism(pending.imported, pending.mode);
    // Only a new family or the end of a load can have an import.
  }, [loading, family?.id, canEdit]);

  // Adds a verified version that the snapshot page copied into this family.
  useEffect(() => {
    if (loading || !family || !canEdit) return;
    const pending = takePendingStartFrom(family);
    if (pending) {
      addFrozenMechanism(
        pending.frozen,
        pending.frozenMechanismId,
        pending.versionName,
      );
    }
    // Only a new family or the end of a load can have a copy. The frozen and
    // the live family have the same ID, so the family object is a dependency.
  }, [loading, family, canEdit]);

  const handleUpdateMechanism = (updatedMechanism: Mechanism) => {
    if (!family) return;
    updateFamily({
      ...family,
      mechanisms: family.mechanisms.map((m) =>
        m.id === updatedMechanism.id ? updatedMechanism : m,
      ),
    });
  };

  const handleDeleteMechanism = (mechanismId: string) => {
    if (!family) return;
    updateFamily({
      ...family,
      mechanisms: family.mechanisms.filter((m) => m.id !== mechanismId),
    });
    setSelectedView({ type: "mechanisms" });
  };

  // Validation
  const validation = useFamilyIssues(family ?? undefined);
  const problemCounts = countItemsWithIssues(validation.issues);

  const openSection = (section: EditorSection) => {
    switch (section) {
      case "species":
        setSelectedView({ type: "species" });
        break;
      case "reactions":
        setSelectedView({ type: "reactions" });
        break;
      case "phases":
        setSelectedView({ type: "phases" });
        break;
      case "mechanisms":
        setSelectedView({ type: "mechanisms" });
        break;
      default:
        setSelectedView({ type: "general" });
        break;
    }
  };

  // Exclude snapshot copy mechanisms from the editable mechanisms list when viewing the editable family
  const verifiedCopyIds = useMemo(() => {
    return new Set((family?.verifiedVersions || []).map((v) => v.mechanismId));
  }, [family?.verifiedVersions]);

  const editableMechanisms = useMemo(() => {
    if (!family?.mechanisms) return [];
    if (isVersionSnapshot) {
      return family.mechanisms;
    }
    return family.mechanisms.filter((m) => !verifiedCopyIds.has(m.id));
  }, [family?.mechanisms, verifiedCopyIds, isVersionSnapshot]);

  // The number of problems of each mechanism, for the mechanism table.
  const problemsByMechanism = useMemo(() => {
    const counts = new Map<string, number>();
    for (const issue of validation.issues) {
      counts.set(issue.mechanismId, (counts.get(issue.mechanismId) ?? 0) + 1);
    }
    return counts;
  }, [validation.issues]);

  // Current selected mechanism
  const currentMechanism = useMemo(() => {
    if (!family || selectedView.type !== "mechanism") return null;
    const match = editableMechanisms.find(
      (m) =>
        m.id === selectedView.mechanismId ||
        (m.sourceObjectId && m.sourceObjectId === selectedView.mechanismId),
    );
    if (match) return match;
    const queryMechId = new URLSearchParams(location.search).get("mechanismId");
    const storedMechId =
      queryMechId || localStorage.getItem("selectedEditorMechanismId");
    if (storedMechId) {
      const storedMatch = editableMechanisms.find(
        (m) =>
          m.id === storedMechId ||
          (m.sourceObjectId && m.sourceObjectId === storedMechId),
      );
      if (storedMatch) return storedMatch;
    }
    return editableMechanisms.length > 0 ? editableMechanisms[0] : null;
  }, [family, selectedView, editableMechanisms, location.search]);

  useEffect(() => {
    if (
      selectedView.type === "mechanism" &&
      currentMechanism &&
      selectedView.mechanismId !== currentMechanism.id
    ) {
      setSelectedView({
        type: "mechanism",
        mechanismId: currentMechanism.id as UUID,
      });
    }
  }, [selectedView, currentMechanism]);

  return (
    <div className="layout-family-editor">
      <header>
        <Header editorMode={editorMode} familyName={family?.name} />
      </header>

      <Paper square component="main" className="content-family-editor">
        {/* Top Header Bar spanning the whole editor */}
        <Box
          className="family-editor-topbar"
          sx={{
            px: { xs: 2, sm: 3 },
            pt: 2,
            pb: 1.5,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 2,
            }}
          >
            {/* Left: Family Name, Visibility Chip, Owner, Public Switch */}
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1.5,
              }}
            >
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 600,
                  fontSize: { xs: "1.25rem", sm: "1.5rem" },
                  color: "text.primary",
                }}
              >
                {family ? family.name : "Families"}
              </Typography>

              {family && (
                <>
                  {/* Status chip */}
                  {!family.isInDatabase ? (
                    <Chip
                      size="small"
                      label="Draft in this browser"
                      color="warning"
                      variant="outlined"
                      data-testid="status-chip-draft"
                      sx={{
                        height: 24,
                        fontSize: "0.8rem",
                        borderRadius: "6px",
                      }}
                    />
                  ) : family.isPublic ? (
                    <Chip
                      size="small"
                      label="Public"
                      variant="outlined"
                      data-testid="status-chip-public"
                      sx={{
                        height: 24,
                        fontSize: "0.8rem",
                        borderRadius: "6px",
                      }}
                    />
                  ) : (
                    <Tooltip title="Private: only the owner, contributors, and admins can view">
                      <Chip
                        size="small"
                        icon={<LockIcon sx={{ fontSize: 14 }} />}
                        label="Private"
                        variant="outlined"
                        data-testid="status-chip-private"
                        sx={{
                          height: 24,
                          fontSize: "0.8rem",
                          borderRadius: "6px",
                        }}
                      />
                    </Tooltip>
                  )}

                  {/* Owner name shown when viewing someone else's family */}
                  {!canEdit && family.owner?.username && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ ml: 0.5, fontSize: "0.875rem" }}
                    >
                      {family.owner.username}
                    </Typography>
                  )}

                  {/* Owner / admin Public switch */}
                  {canChangeVisibility && (
                    <Tooltip
                      title={
                        family.isModified
                          ? "The switch is disabled when changes are not saved."
                          : ""
                      }
                    >
                      <span>
                        <FormControlLabel
                          labelPlacement="start"
                          sx={{ ml: 1, mr: 0 }}
                          label={
                            <Typography
                              variant="body2"
                              sx={{ fontSize: "0.875rem" }}
                            >
                              Public
                            </Typography>
                          }
                          control={
                            <Switch
                              size="small"
                              checked={Boolean(family.isPublic)}
                              disabled={Boolean(family.isModified)}
                              onChange={handleTogglePublicSwitch}
                              data-testid="public-switch"
                            />
                          }
                        />
                      </span>
                    </Tooltip>
                  )}
                </>
              )}
            </Box>

            {/* Right: Actions (Import / Export, Unsaved changes / Save / Discard OR Edit a copy) */}
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1.5,
              }}
            >
              {family && (
                <ImportExportMenu
                  family={family}
                  currentMechanism={currentMechanism}
                  onImportIntoFamily={
                    canEdit && !isVersionSnapshot
                      ? handleImportMechanism
                      : undefined
                  }
                  onImportNewFamily={openImportedFamily}
                />
              )}
              {family && canEdit && !family.isInDatabase && (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                  }}
                  data-testid="draft-actions-bar"
                >
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    startIcon={<CloudUploadIcon />}
                    onClick={handleUploadClick}
                    data-testid="upload-family-button"
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    Save to account
                  </Button>
                </Box>
              )}

              {/* The bar keeps its space when there are no changes, so that
                  the header does not move when the user makes a change. */}
              {family && canEdit && family.isInDatabase && (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    visibility: family.isModified ? "visible" : "hidden",
                  }}
                  aria-hidden={!family.isModified}
                  data-testid={
                    family.isModified ? "unsaved-changes-bar" : undefined
                  }
                >
                  <Typography
                    variant="body2"
                    sx={{
                      color: "error.main",
                      fontWeight: 500,
                      display: "flex",
                      alignItems: "center",
                      gap: 0.5,
                    }}
                  >
                    <Box
                      component="span"
                      sx={{ fontSize: "1.2rem", lineHeight: 0 }}
                    >
                      •
                    </Box>{" "}
                    Unsaved changes
                  </Typography>
                  <TextField
                    size="small"
                    placeholder="Optional change note..."
                    value={saveNote}
                    onChange={(e) => setSaveNote(e.target.value)}
                    variant="outlined"
                    sx={{
                      width: 220,
                      "& .MuiInputBase-input": {
                        py: 0.5,
                        px: 1,
                        fontSize: "0.85rem",
                      },
                    }}
                    inputProps={{
                      "data-testid": "save-note-input",
                    }}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={handleDiscardChanges}
                    data-testid="discard-changes-button"
                    sx={{ textTransform: "none", minWidth: 70 }}
                  >
                    Discard
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    onClick={() => void handleSaveChanges()}
                    data-testid="save-changes-button"
                    sx={{ textTransform: "none", minWidth: 70 }}
                  >
                    Save
                  </Button>
                </Box>
              )}

              {family && !canEdit && (
                <Button
                  color="primary"
                  variant="contained"
                  size="small"
                  onClick={handleEditCopy}
                  data-testid="banner-edit-copy-button"
                  sx={{ textTransform: "none", fontWeight: 600 }}
                >
                  Edit a copy
                </Button>
              )}
            </Box>
          </Box>

          {/* Read-Only Viewing Banner across the top if !canEdit */}
          {family && !canEdit && (
            <Alert
              severity="info"
              sx={{
                mt: 1.5,
                bgcolor: (theme) => alpha(theme.palette.info.main, 0.1),
                color: "text.primary",
                py: 0.5,
                px: 2,
                "& .MuiAlert-icon": { display: "none" },
              }}
              data-testid="readonly-viewing-banner"
            >
              You are viewing {family.owner?.username || "another user"}&apos;s
              family. Edit a copy to change it.
            </Alert>
          )}

          {/* Version Snapshot Read-Only Banner with Back and Start From Version buttons */}
          {isVersionSnapshot && (
            <Alert
              severity="info"
              icon={<LockIcon />}
              action={
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Button
                    color="inherit"
                    size="small"
                    onClick={() => {
                      if (returnToParam) {
                        navigate(returnToParam);
                      } else {
                        const storedMechId = localStorage.getItem(
                          "selectedEditorMechanismId",
                        );
                        const targetUrl = storedMechId
                          ? `/editor?id=${family?.id}&mechanismId=${storedMechId}`
                          : `/editor?id=${family?.id}`;
                        navigate(targetUrl);
                      }
                    }}
                  >
                    Back
                  </Button>
                  <Button
                    color="inherit"
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      const storedMechId = localStorage.getItem(
                        "selectedEditorMechanismId",
                      );
                      const targetUrl = storedMechId
                        ? `/editor?id=${family?.id}&mechanismId=${storedMechId}`
                        : `/editor?id=${family?.id}`;
                      navigate(targetUrl);
                    }}
                    sx={{ textTransform: "none" }}
                  >
                    View latest editable version
                  </Button>
                  <StartFromVersionMenu
                    variant="contained"
                    canAddToFamily={
                      !isArchivedFamily && (isOwner || isAdmin || isContributor)
                    }
                    onSelect={handleStartFromSnapshot}
                  />
                </Box>
              }
              sx={{ mt: 1.5 }}
            >
              Viewing verified version snapshot (Read-only).
            </Alert>
          )}

          {/* In-page Error Alert */}
          {inPageError && (
            <Alert
              severity="error"
              onClose={() => setInPageError(null)}
              sx={{ mt: 1.5 }}
              data-testid="in-page-error-alert"
            >
              {inPageError}
            </Alert>
          )}
        </Box>

        {/* The success message floats at the lower right and closes by
            itself, so that the page does not move. */}
        <Snackbar
          open={inPageSuccess !== null}
          autoHideDuration={4000}
          onClose={(_event, reason) => {
            if (reason !== "clickaway") setInPageSuccess(null);
          }}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert
            severity="success"
            variant="filled"
            onClose={() => setInPageSuccess(null)}
            data-testid="in-page-success-alert"
          >
            {inPageSuccess}
          </Alert>
        </Snackbar>

        {/* The error message stays until the user closes it, so that the
            user can read it. */}
        <Snackbar
          open={snackbarError !== null}
          onClose={(_event, reason) => {
            if (reason !== "clickaway") setSnackbarError(null);
          }}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert
            severity="error"
            variant="filled"
            onClose={() => setSnackbarError(null)}
            data-testid="snackbar-error-alert"
          >
            {snackbarError}
          </Alert>
        </Snackbar>

        {/* Lower Body: Left Sidebar + Main Content */}
        {!family ? (
          <Box sx={{ textAlign: "center", py: 8, flex: 1 }}>
            <Typography variant="h5" color="text.secondary" sx={{ mb: 2 }}>
              No family is currently selected.
            </Typography>
            <Box sx={{ display: "flex", justifyContent: "center", gap: 2 }}>
              <Button
                variant="contained"
                color="primary"
                onClick={() => navigate("/")}
              >
                Browse Families
              </Button>
            </Box>
          </Box>
        ) : (
          <Box className="family-editor-body">
            {/* Left Sidebar */}
            <Box
              className="family-editor-sidebar"
              sx={{
                borderColor: "divider",
                bgcolor: "background.paper",
              }}
            >
              <Box sx={{ flex: 1, minHeight: 0 }}>
                {/* FAMILY Section Header */}
                <Typography
                  variant="caption"
                  sx={{
                    color: "text.secondary",
                    fontWeight: 700,
                    fontSize: "0.75rem",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    px: 1,
                    mb: 0.5,
                    display: "block",
                  }}
                >
                  FAMILY
                </Typography>

                {/* General Info */}
                <SidebarItem
                  label="General Info"
                  isSelected={selectedView.type === "general"}
                  onClick={() => {
                    setSelectedView({ type: "general" });
                  }}
                  testId="family-info-tab"
                />

                {/* Reactions */}
                <SidebarItem
                  label="Reactions"
                  count={family.reactions.length}
                  problemCount={problemCounts.reaction}
                  isSelected={selectedView.type === "reactions"}
                  onClick={() => {
                    setSelectedView({ type: "reactions" });
                  }}
                  testId="family-reactions-tab"
                />

                {/* Species */}
                <SidebarItem
                  label="Species"
                  count={family.species.length}
                  problemCount={problemCounts.species}
                  isSelected={selectedView.type === "species"}
                  onClick={() => {
                    setSelectedView({ type: "species" });
                  }}
                  testId="family-species-tab"
                />

                {/* Phases */}
                <SidebarItem
                  label="Phases"
                  count={family.phases.length}
                  problemCount={problemCounts.phase}
                  isSelected={selectedView.type === "phases"}
                  onClick={() => {
                    setSelectedView({ type: "phases" });
                  }}
                  testId="family-phases-tab"
                />

                {/* Groups */}
                <SidebarItem
                  label="Groups"
                  count={
                    (family.speciesGroups?.length ?? 0) +
                    (family.reactionGroups?.length ?? 0)
                  }
                  isSelected={selectedView.type === "groups"}
                  onClick={() => {
                    setSelectedView({ type: "groups" });
                  }}
                  testId="family-groups-tab"
                />

                {/* Mechanisms */}
                <SidebarItem
                  label="Mechanisms"
                  count={editableMechanisms.length}
                  problemCount={problemsByMechanism.size}
                  isSelected={
                    selectedView.type === "mechanisms" ||
                    selectedView.type === "mechanism"
                  }
                  onClick={() => {
                    setSelectedView({ type: "mechanisms" });
                  }}
                  testId="family-mechanisms-tab"
                />

                {/* History */}
                {canViewHistory && (
                  <SidebarItem
                    label="History"
                    isSelected={selectedView.type === "history"}
                    onClick={() => {
                      setSelectedView({ type: "history" });
                    }}
                    testId="family-history-tab"
                  />
                )}
              </Box>
            </Box>

            {/* Main Content Area */}
            <Box className="family-editor-main">
              <FamilyValidationProvider value={{ ...validation, openSection }}>
                {selectedView.type === "general" && (
                  <GeneralInfoView
                    family={family}
                    updateFamily={updateFamily}
                    readOnly={!canEdit}
                    onPublish={handleSaveDraftToAccount}
                    onDelete={confirmDeleteFamily}
                    onChangeVisibility={(isPublic) => {
                      if (isPublic) {
                        handleTogglePublicSwitch();
                      } else {
                        saveFamilyChanges({
                          ...family,
                          isPublic: false,
                          isModified: true,
                        }).then((saved) => {
                          setFamily(saved);
                          setOriginalFamily(structuredClone(saved));
                        });
                      }
                    }}
                  />
                )}
                {selectedView.type === "reactions" && (
                  <ReactionsView
                    family={family}
                    updateFamily={updateFamily}
                    readOnly={!canEdit}
                    canViewHistory={canViewHistory}
                    onError={setSnackbarError}
                    onSuccess={setInPageSuccess}
                    onOpenMechanism={(mechanismId) => {
                      localStorage.setItem(
                        "selectedEditorMechanismId",
                        mechanismId,
                      );
                      setSelectedView({ type: "mechanism", mechanismId });
                    }}
                  />
                )}
                {selectedView.type === "species" && (
                  <SpeciesView
                    family={family}
                    updateFamily={updateFamily}
                    readOnly={!canEdit}
                    canViewHistory={canViewHistory}
                    onError={setSnackbarError}
                    onSuccess={setInPageSuccess}
                  />
                )}
                {selectedView.type === "phases" && (
                  <PhaseView
                    family={family}
                    updateFamily={updateFamily}
                    readOnly={!canEdit}
                  />
                )}
                {selectedView.type === "groups" && (
                  <GroupsView
                    family={family}
                    updateFamily={updateFamily}
                    readOnly={!canEdit}
                  />
                )}
                {selectedView.type === "history" && (
                  <HistoryView family={family} />
                )}
                {selectedView.type === "mechanisms" && (
                  <MechanismTable
                    mechanisms={editableMechanisms}
                    verifiedVersions={family.verifiedVersions ?? []}
                    problemsByMechanism={problemsByMechanism}
                    onOpen={(id) => {
                      localStorage.setItem("selectedEditorMechanismId", id);
                      setSelectedView({ type: "mechanism", mechanismId: id });
                    }}
                    onAdd={
                      canEdit
                        ? () => setMechanismCreationModalOpen(true)
                        : undefined
                    }
                  />
                )}
                {selectedView.type === "mechanism" && (
                  <Button
                    size="small"
                    startIcon={<ArrowBackIcon />}
                    onClick={() => setSelectedView({ type: "mechanisms" })}
                    data-testid="back-to-mechanisms"
                    sx={{ alignSelf: "flex-start", mb: 1 }}
                  >
                    Mechanisms
                  </Button>
                )}
                {selectedView.type === "mechanism" &&
                  (currentMechanism ? (
                    <MechanismEditor
                      family={family}
                      mechanism={currentMechanism}
                      updateMechanism={handleUpdateMechanism}
                      onUpdateFamily={syncVerifiedVersionsFromServer}
                      onDeleteMechanism={handleDeleteMechanism}
                      onStartFromVersion={handleStartFromVersion}
                      onCopyMechanism={
                        isVersionSnapshot
                          ? undefined
                          : (target) =>
                              handleCopyMechanism(currentMechanism.id, target)
                      }
                      readOnly={!canEdit}
                    />
                  ) : (
                    <Box sx={{ py: 4, textAlign: "center" }}>
                      <Typography color="text.secondary">
                        Mechanism not found.
                      </Typography>
                    </Box>
                  ))}
              </FamilyValidationProvider>
            </Box>
          </Box>
        )}
      </Paper>

      <footer>
        <Footer />
      </footer>

      {/* Modals */}
      <MechanismCreationModal
        open={mechanismCreationModalOpen}
        familyId={family?.id ?? ("" as UUID)}
        onClose={() => setMechanismCreationModalOpen(false)}
        onSubmit={handleCreateMechanism}
      />

      <ValidationErrorsModal
        open={validationErrors.length > 0}
        onClose={() => setValidationErrors([])}
        message="Fix these problems before making this family public:"
        family={family ?? ({} as Family)}
        errors={validationErrors}
      />

      <ConfirmActionModal
        open={openPublishModal}
        onClose={() => setOpenPublishModal(false)}
        onAction={() => {
          handleSaveDraftToAccount();
          setOpenPublishModal(false);
        }}
        message="This saves the family to the server as a private family. Only you can see it until you make it public."
        subtitle="Are you sure you want to continue?"
        confirmColor="secondary"
      />

      <ConfirmActionModal
        open={importedFamilyToOpen !== null}
        onClose={() => setImportedFamilyToOpen(null)}
        onAction={() => {
          if (importedFamilyToOpen) goToImportedFamily(importedFamilyToOpen);
          setImportedFamilyToOpen(null);
        }}
        message={`The changes to "${family?.name ?? ""}" are not saved. If you open the new family, you lose these changes.`}
        subtitle="Save the changes first, or open the new family now."
        confirmColor="warning"
        confirmLabel="Open the new family"
      />

      {loading && (
        <CircularProgress
          sx={{
            position: "fixed",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 9999,
          }}
          size="4rem"
        />
      )}
    </div>
  );
};

interface SidebarItemProps {
  label: string;
  count?: number;
  problemCount?: number;
  isSelected: boolean;
  onClick: () => void;
  testId?: string;
  ariaLabel?: string;
}

const SidebarItem: React.FC<SidebarItemProps> = ({
  label,
  count,
  problemCount,
  isSelected,
  onClick,
  testId,
  ariaLabel,
}) => {
  return (
    <Box
      onClick={onClick}
      role="button"
      tabIndex={0}
      data-testid={testId}
      aria-label={ariaLabel || label}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        py: 0.75,
        px: 1.5,
        my: 0.35,
        borderRadius: "8px",
        cursor: "pointer",
        border: "1px solid",
        borderColor: (theme) =>
          isSelected
            ? theme.palette.mode === "dark"
              ? "grey.500"
              : "grey.800"
            : "transparent",
        bgcolor: isSelected
          ? (theme) => alpha(theme.palette.text.primary, 0.06)
          : "transparent",
        "&:hover": {
          bgcolor: isSelected
            ? (theme) => alpha(theme.palette.text.primary, 0.1)
            : "action.hover",
        },
        transition: "all 0.15s ease",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          minWidth: 0,
          pr: 1,
        }}
      >
        <Typography
          variant="body2"
          noWrap
          sx={{
            fontWeight: isSelected ? 600 : 400,
            color: "text.primary",
            fontSize: "0.92rem",
          }}
        >
          {label}
        </Typography>
        {Boolean(problemCount && problemCount > 0) && (
          <ProblemCount count={problemCount!} />
        )}
      </Box>
      {count !== undefined && (
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            fontSize: "0.9rem",
            fontWeight: 500,
            flexShrink: 0,
          }}
        >
          {count}
        </Typography>
      )}
    </Box>
  );
};

export {
  GeneralInfoView,
  MechanismsView,
  PhaseView,
  ReactionsView,
  SpeciesView,
  ContributorsView,
  HistoryView,
};

export default FamilyEditor;
