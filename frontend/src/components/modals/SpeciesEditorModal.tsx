import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  InputAdornment,
  Modal,
  Snackbar,
  TextField,
  Typography,
} from "@mui/material";
import { speciesExclusiveConflict } from "../../helpers/editorHelpers";
import React, { useLayoutEffect, useState } from "react";
import { Species, SpeciesGroup } from "../../types/chemistryModels";
import { UUID } from "crypto";
import { sortGroups } from "../../helpers/groups";
import UnitComponent from "../UnitComponent";
import { modalStyle } from "./modalStyle";
import { OtherPropertiesField } from "../OtherPropertiesField";

type SpeciesEditorModalProps = {
  open: boolean;
  onClose: () => void;
  /**
   * Saves the species. With speciesGroups, it also gives the ids of the
   * species groups that the species is in after the edit.
   */
  onUpdate: (species: Species, groupIds?: Array<UUID>) => void;
  species?: Species;
  /**
   * The species groups of the family. With them, the editor has a Groups
   * field.
   */
  speciesGroups?: Array<SpeciesGroup>;
};

const stringDisplayValues = [
  {
    name: "Name",
    key: "name",
    id: "name",
  },
  {
    name: "Description",
    key: "description",
    id: "description",
  },
];

const numericDisplayValues = [
  {
    name: "Absolute tolerance",
    key: "absoluteTolerance",
    id: "absolute-tolerance",
    units: "mol m-3",
  },
  {
    name: "Constant concentration",
    key: "constantConcentration",
    id: "constant-concentration",
    units: "mol m-3",
  },
  {
    name: "Constant mixing ratio",
    key: "constantMixingRatio",
    id: "constant-mixing-ratio",
    units: "mol mol-1",
  },
  {
    name: "Molecular weight",
    key: "molecularWeight",
    id: "molecular-weight",
    units: "kg mol-1",
  },
];

export const SpeciesEditorModal: React.FC<SpeciesEditorModalProps> = ({
  open,
  onClose,
  onUpdate,
  species,
  speciesGroups,
}) => {
  const [modifiedSpecies, setModifiedSpecies] = useState<Species | undefined>();
  const [groupIds, setGroupIds] = useState<Array<UUID>>([]);
  const [showAlert, setShowAlert] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<string>("None");

  useLayoutEffect(() => {
    setModifiedSpecies(species);
  }, [species]);

  // The groups of the species when the editor opens.
  useLayoutEffect(() => {
    setGroupIds(
      (speciesGroups ?? [])
        .filter((group) => species && group.speciesIds.includes(species.id))
        .map((group) => group.id),
    );
  }, [species, speciesGroups, open]);

  const getDisplayValue = (key: keyof Species) => {
    const currentValue = modifiedSpecies?.[key] ?? species?.[key];
    return currentValue == null ? "" : String(currentValue);
  };

  const handleUpdateSpecies = () => {
    if (!modifiedSpecies?.name) {
      setAlertMessage("Name must not be empty!");
      setShowAlert(true);
      return;
    }

    if (speciesExclusiveConflict(modifiedSpecies)) {
      setAlertMessage(
        "A species may set only one of: constant concentration, constant mixing ratio, or third body.",
      );
      setShowAlert(true);
      return;
    }

    if (modifiedSpecies) {
      onUpdate(modifiedSpecies, speciesGroups ? groupIds : undefined);
    }
    onClose();
  };

  const changeSpeciesProperties = (properties: Partial<Species>) => {
    setModifiedSpecies({
      ...modifiedSpecies!,
      ...properties,
    });
  };

  const handleAlertClose = () => setShowAlert(false);

  return (
    <div>
      <Modal open={open} onClose={onClose}>
        <Box sx={modalStyle} role="menu">
          {species ? (
            <>
              <Typography color="textPrimary" variant="h5">
                Edit Species Properties
              </Typography>
              {stringDisplayValues.map((item) => (
                <TextField
                  color="primary"
                  key={`${species.id}-${item.id}`}
                  id={`${species.id}-${item.id}`}
                  required={item.key === "name"}
                  sx={{
                    width: "100%",
                  }}
                  value={getDisplayValue(item.key as keyof Species)}
                  label={item.name}
                  type="text"
                  onChange={(event) => {
                    changeSpeciesProperties({
                      [item.key]: event.target.value,
                    });
                  }}
                />
              ))}
              {numericDisplayValues.map((item) => (
                <TextField
                  color="primary"
                  key={`${species.id}-${item.id}`}
                  id={`${species.id}-${item.id}`}
                  onWheel={(event) =>
                    event.target instanceof HTMLElement && event.target.blur()
                  }
                  sx={{
                    width: "100%",
                    // Removes up and down arrows for number
                    "& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button":
                      {
                        display: "none",
                      },
                    "& input[type=number]": {
                      MozAppearance: "textfield",
                    },
                  }}
                  value={getDisplayValue(item.key as keyof Species)}
                  label={item.name}
                  type="number"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="start">
                          <UnitComponent units={item.units} />
                        </InputAdornment>
                      ),
                    },
                  }}
                  onChange={(event) => {
                    const num = parseFloat(event.target.value);
                    changeSpeciesProperties({
                      [item.key]:
                        event.target.value.length === 0 ? undefined : num,
                    });
                  }}
                />
              ))}
              <FormControlLabel
                control={
                  <Checkbox
                    checked={modifiedSpecies?.isThirdBody ?? false}
                    onChange={(event) =>
                      changeSpeciesProperties({
                        isThirdBody: event.target.checked,
                      })
                    }
                  />
                }
                label="Third body (M)"
              />
              {speciesGroups && (
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={sortGroups(speciesGroups).map((group) => group.id)}
                  value={groupIds}
                  getOptionLabel={(id) =>
                    speciesGroups.find((group) => group.id === id)?.name ?? ""
                  }
                  onChange={(_event, value) => setGroupIds(value)}
                  noOptionsText="This family has no species groups."
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Groups"
                      inputProps={{
                        ...params.inputProps,
                        "aria-label": "Groups",
                      }}
                    />
                  )}
                />
              )}
              <OtherPropertiesField
                noun="species"
                item="species"
                properties={(modifiedSpecies ?? species).otherProperties}
                onChange={(otherProperties) =>
                  changeSpeciesProperties({ otherProperties })
                }
              />
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "row",
                  columnGap: "1em",
                }}
              >
                <Button
                  sx={{
                    flex: 1,
                  }}
                  aria-label="Done editing species."
                  data-testid="save-species-changes"
                  color="primary"
                  variant="contained"
                  onClick={handleUpdateSpecies}
                >
                  Done
                </Button>
                <Button
                  sx={{
                    flex: 1,
                  }}
                  aria-label="Cancel Edit"
                  variant="outlined"
                  onClick={onClose}
                >
                  Cancel
                </Button>
              </Box>
            </>
          ) : (
            <>
              <Typography variant="h5">Species not found</Typography>
              <Button variant="contained" color="warning" onClick={onClose}>
                Exit
              </Button>
            </>
          )}
        </Box>
      </Modal>
      <Snackbar
        open={showAlert}
        autoHideDuration={5000}
        onClose={handleAlertClose}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={handleAlertClose}
          severity="warning"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {alertMessage}
        </Alert>
      </Snackbar>
    </div>
  );
};
