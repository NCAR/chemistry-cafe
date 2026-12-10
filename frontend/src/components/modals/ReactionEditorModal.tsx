import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  Modal,
  Snackbar,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import React, { useLayoutEffect, useState } from "react";
import {
  Family,
  Product,
  Reactant,
  Reaction,
  ReactionTypeName,
  ReactionAttribute,
  reactionAttributeOptions,
  ReactionConfiguration,
  reactionConfigurations,
  ReactionSpeciesCount,
  Species,
  supportedReactionTypes,
} from "../../types/chemistryModels";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { bySpeciesName, SelectSpeciesButton } from "../SelectSpeciesButton";
import { reactionTypeToString } from "../../helpers/stringify";
import { modalStyle } from "./modalStyle";
import { OtherPropertiesField } from "../OtherPropertiesField";
import { sortGroups } from "../../helpers/groups";
import { UUID } from "crypto";
import { useUserPreferences } from "../UserPreferencesContext";
import {
  fromDisplayValue,
  parameterOrder,
  rateUnitLabel,
  rateUnitsFor,
  roundDisplayValue,
  toDisplayValue,
} from "../../helpers/rateUnits";
import { UnitText } from "../RateUnitText";
import {
  activationValues,
  isActivationParameter,
  otherActivationText,
  showsAttribute,
  withActivationValue,
} from "../../helpers/activationEnergy";
import {
  formatBranchedEquation,
  formatEquation,
  parseBranchedEquation,
  parseEquation,
} from "../../helpers/equationParser";
import {
  RateConstantFormula,
  reactionTypeDocs,
} from "../familyEditor/ReactionTypeInfo";

// Hides the up and down arrows of a number field.
const numberFieldSx = {
  "& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button": {
    display: "none",
  },
  "& input[type=number]": {
    MozAppearance: "textfield",
  },
};

// A scroll over a number field changes the page, not the value.
const blurOnWheel = (event: React.WheelEvent) =>
  event.target instanceof HTMLElement && event.target.blur();

type SpeciesEntry = {
  speciesId: UUID;
  coefficient: number;
  branch?: string;
};

export type PhaseSpeciesAddition = {
  phaseId: UUID;
  speciesIds: Array<UUID>;
};

type SpeciesRowsProps = {
  title: string;
  entries: Array<SpeciesEntry>;
  family: Family;
  availableSpecies: Family["species"];
  /** Species that the add button does not offer, for example from another branch */
  unavailable?: Array<string>;
  /** The most species that the list can have. The add button hides at this count. */
  maxEntries?: number;
  addLabel: string;
  removeLabel: string;
  newEntry: (speciesId: UUID) => SpeciesEntry;
  onChange: (entries: Array<SpeciesEntry>) => void;
  /**
   * Changes when the equation field replaces the entries, so that the
   * coefficient fields show the new values.
   */
  version: number;
};

/**
 * Edits a list of reactants or products. Each species is one compact row with
 * its name, its coefficient, and a remove button.
 */
const SpeciesRows = ({
  title,
  entries,
  family,
  availableSpecies,
  unavailable,
  maxEntries,
  addLabel,
  removeLabel,
  newEntry,
  onChange,
  version,
}: SpeciesRowsProps) => (
  <Box>
    <Box sx={{ display: "flex", alignItems: "center" }}>
      <Typography color="textPrimary" variant="subtitle2">
        {title}
      </Typography>
      {(maxEntries === undefined || entries.length < maxEntries) && (
        <SelectSpeciesButton
          aria-label={addLabel}
          onSelect={(species) => onChange([...entries, newEntry(species.id)])}
          species={availableSpecies.filter(
            (species) =>
              !entries.some((e) => e.speciesId === species.id) &&
              !unavailable?.includes(species.id),
          )}
        />
      )}
    </Box>
    {entries.length === 0 && (
      <Typography color="textSecondary" variant="body2">
        None
      </Typography>
    )}
    {entries.map((entry, index) => {
      const species = family.species.find((e) => e.id === entry.speciesId);
      const replace = (changed: SpeciesEntry) =>
        onChange(
          entries.map((e) => (e.speciesId === entry.speciesId ? changed : e)),
        );
      return (
        <Box
          key={`${title}-${entry.speciesId}-${index}-${version}`}
          sx={{
            display: "flex",
            alignItems: "center",
            columnGap: 1,
            // Room for the label on the top border of the coefficient field.
            paddingTop: 1,
          }}
        >
          <Typography color="textPrimary" sx={{ flex: 1, minWidth: 0 }} noWrap>
            {species?.name || "<No Name>"}
          </Typography>
          <TextField
            size="small"
            label="Coefficient"
            type="number"
            defaultValue={entry.coefficient}
            error={entry.coefficient <= 0}
            // Wide enough for a value such as 0.00000652.
            sx={{ ...numberFieldSx, width: "9.5em" }}
            onWheel={blurOnWheel}
            onChange={(event) => {
              const coefficient = Number.parseFloat(event.target.value);
              if (Number.isFinite(coefficient)) {
                replace({ ...entry, coefficient });
              }
            }}
          />
          <IconButton
            size="small"
            aria-label={removeLabel}
            color="error"
            onClick={() =>
              onChange(entries.filter((e) => e.speciesId !== entry.speciesId))
            }
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      );
    })}
  </Box>
);

type SingleSpeciesSelectProps = {
  label: string;
  speciesId?: UUID;
  species: Array<Species>;
  allSpecies?: Array<Species>;
  onChange: (speciesId?: UUID) => void;
};

/**
 * Selects one species with a search, for example the gas phase species of a
 * reaction. The species are in alphabetical order. The clear button selects
 * no species.
 */
const SingleSpeciesSelect = ({
  label,
  speciesId,
  species,
  allSpecies,
  onChange,
}: SingleSpeciesSelectProps) => {
  const current = speciesId
    ? (species.find((s) => s.id === speciesId) ??
      allSpecies?.find((s) => s.id === speciesId) ??
      null)
    : null;
  const options =
    current && !species.some((s) => s.id === current.id)
      ? [current, ...species].sort(bySpeciesName)
      : [...species].sort(bySpeciesName);

  return (
    <Autocomplete
      size="small"
      fullWidth
      value={current}
      options={options}
      getOptionLabel={(option) => option.name || "<No Name>"}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      noOptionsText="No species found"
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder="Search species" />
      )}
      onChange={(_, selected) => onChange(selected?.id)}
    />
  );
};

type ReactionEditorModalProps = {
  open: boolean;
  onClose: () => void;
  onUpdate: (
    reaction: Reaction,
    phaseSpeciesAdditions: Array<PhaseSpeciesAddition>,
  ) => void;
  reaction?: Reaction;
  family: Family;
};

export const ReactionEditorModal: React.FC<ReactionEditorModalProps> = ({
  open,
  onClose,
  onUpdate,
  reaction,
  family,
}) => {
  const [modifiedReaction, setModifiedReaction] = useState<
    Reaction | undefined
  >(reaction);

  const [defaultAttributes, setDefaultAttributes] = useState<
    Record<string, ReactionAttribute>
  >({});

  const [currentConfiguration, setCurrentConfiguration] =
    useState<ReactionConfiguration>(reactionConfigurations.NONE);

  const { preferences } = useUserPreferences();
  const { activationParameter } = preferences;
  const rateUnits = rateUnitsFor(preferences.rateUnits, modifiedReaction?.type);
  const [phaseSpeciesAdditions, setPhaseSpeciesAdditions] = useState<
    Array<PhaseSpeciesAddition>
  >([]);
  const selectedPhase = family.phases
    .filter((phase) => phase.id === modifiedReaction?.gasPhaseId)
    .map((phase) => ({
      ...phase,
      speciesIds: [
        ...new Set([
          ...phase.speciesIds,
          ...phaseSpeciesAdditions
            .filter((addition) => addition.phaseId === phase.id)
            .flatMap((addition) => addition.speciesIds),
        ]),
      ],
    }))[0];
  const availableSpecies = selectedPhase
    ? family.species.filter((species) =>
        selectedPhase.speciesIds.includes(species.id),
      )
    : family.phases.length === 0
      ? family.species
      : [];

  // The text of the equation field while the user changes it, or null when
  // the field shows the reactants and products of the rows.
  const [equationDraft, setEquationDraft] = useState<string | null>(null);
  const [equationErrors, setEquationErrors] = useState<Array<string>>([]);
  const [speciesVersion, setSpeciesVersion] = useState<number>(0);

  const [errorMessage, setErrorMessage] = useState<string>("");
  const [showAlert, setShowAlert] = useState<boolean>(false);
  const [pendingPhaseChange, setPendingPhaseChange] = useState<{
    phaseId: UUID;
    missingSpeciesIds: Array<UUID>;
  } | null>(null);

  const changeReactionProperties = (properties: Partial<Reaction>) => {
    setModifiedReaction({
      ...modifiedReaction!,
      ...properties,
    });
  };

  const getReactionAttributes = (
    type?: ReactionTypeName,
  ): Record<string, ReactionAttribute> => {
    if (!type) {
      return reactionAttributeOptions.NONE;
    }
    return reactionAttributeOptions[type];
  };

  const getReactionConfiguration = (
    type?: ReactionTypeName,
  ): ReactionConfiguration => {
    if (!type) {
      return reactionConfigurations.NONE;
    }
    return reactionConfigurations[type];
  };

  const handleAlertClose = () => {
    setShowAlert(false);
  };

  const changeReactionPhase = (phaseId: UUID) => {
    changeReactionProperties({ gasPhaseId: phaseId });
    setEquationDraft(null);
    setEquationErrors([]);
    setSpeciesVersion((version) => version + 1);
  };

  const confirmPhaseChange = () => {
    if (!pendingPhaseChange) {
      return;
    }

    setPhaseSpeciesAdditions((additions) => {
      const existing = additions.find(
        (addition) => addition.phaseId === pendingPhaseChange.phaseId,
      );
      if (!existing) {
        return [
          {
            phaseId: pendingPhaseChange.phaseId,
            speciesIds: pendingPhaseChange.missingSpeciesIds,
          },
        ];
      }

      return [
        {
          ...existing,
          speciesIds: [
            ...new Set([
              ...existing.speciesIds,
              ...pendingPhaseChange.missingSpeciesIds,
            ]),
          ],
        },
      ];
    });
    changeReactionPhase(pendingPhaseChange.phaseId);
    setPendingPhaseChange(null);
  };

  useLayoutEffect(() => {
    setModifiedReaction(reaction);
    setEquationDraft(null);
    setEquationErrors([]);
    setPendingPhaseChange(null);
    setPhaseSpeciesAdditions([]);
    const attributes = getReactionAttributes(reaction?.type);
    setDefaultAttributes(attributes);
    const configuration = getReactionConfiguration(reaction?.type);
    setCurrentConfiguration(configuration);
  }, [reaction]);

  useLayoutEffect(() => {
    const updatedReactionProperties: Partial<Reaction> = {};

    // Converts previous reactant selection to current count
    switch (currentConfiguration.reactantCount) {
      case ReactionSpeciesCount.NONE:
        updatedReactionProperties.reactants = [];
        break;
      case ReactionSpeciesCount.ONE:
        updatedReactionProperties.reactants =
          modifiedReaction?.reactants && modifiedReaction.reactants.length > 0
            ? modifiedReaction.reactants.slice(0, 1)
            : modifiedReaction?.gasPhaseSpeciesId
              ? [
                  {
                    speciesId: modifiedReaction.gasPhaseSpeciesId,
                    coefficient: 1,
                  },
                ]
              : [];
        break;
      case ReactionSpeciesCount.MANY:
        updatedReactionProperties.reactants =
          modifiedReaction?.reactants && modifiedReaction.reactants.length > 0
            ? modifiedReaction.reactants
            : modifiedReaction?.gasPhaseSpeciesId
              ? [
                  {
                    speciesId: modifiedReaction.gasPhaseSpeciesId,
                    coefficient: 1,
                  },
                ]
              : [];
        break;
    }

    // Converts previous product selection to current count
    switch (currentConfiguration.productCount) {
      case ReactionSpeciesCount.NONE:
        updatedReactionProperties.products = [];
        break;
      case ReactionSpeciesCount.ONE:
        updatedReactionProperties.products =
          modifiedReaction?.products.slice(0, 1) ?? [];
        break;
      case ReactionSpeciesCount.MANY:
        updatedReactionProperties.products = modifiedReaction?.products ?? [];
        break;
    }

    // Clears gas-phase species when the reaction type no longer uses them.
    updatedReactionProperties.gasPhaseSpeciesId =
      currentConfiguration.hasGasPhaseSpecies
        ? (modifiedReaction?.gasPhaseSpeciesId ??
          modifiedReaction?.reactants[0]?.speciesId)
        : undefined;

    changeReactionProperties(updatedReactionProperties);
  }, [defaultAttributes, currentConfiguration]);

  // The product branches that the editor shows as separate lists, for
  // example the alkoxy and nitrate products of a branched reaction. A type
  // with one branch gives that branch to all of its products.
  const productBranches =
    (currentConfiguration.branches?.length ?? 0) > 1
      ? currentConfiguration.branches!
      : [];
  // A product with a missing or unknown branch is in the first branch, so
  // that it shows in a list.
  const branchOf = (product: Product) =>
    product.branch && productBranches.includes(product.branch)
      ? product.branch
      : productBranches[0];
  const withDefaultBranch = <Entry extends object>(entry: Entry) => {
    const branch = currentConfiguration.branches?.[0];
    return branch === undefined ? entry : { ...entry, branch };
  };

  /**
   * Reads the equation field into reactants and products. A type with more
   * than one product branch separates the products of each branch with "|".
   * It also checks the number of species that the reaction type allows.
   */
  const readEquation = (text: string) => {
    let errors: Array<string>;
    let newReactants: Array<Reactant>;
    let newProducts: Array<Product>;
    if (productBranches.length > 0) {
      const parsed = parseBranchedEquation(
        text,
        availableSpecies,
        productBranches,
      );
      errors = [...parsed.errors];
      newReactants = parsed.reactants;
      newProducts = parsed.products;
      // The database keeps one product row for each species, so a species
      // can be in only one branch.
      const seen = new Set<string>();
      for (const product of newProducts) {
        if (seen.has(product.speciesId)) {
          const name = family.species.find(
            (s) => s.id === product.speciesId,
          )?.name;
          errors.push(`${name} can be in only one product branch`);
        }
        seen.add(product.speciesId);
      }
    } else {
      const parsed = parseEquation(text, availableSpecies);
      errors = [...parsed.errors];
      newReactants = parsed.reactants;
      newProducts = parsed.products.map(withDefaultBranch);
    }

    const checkCount = (
      count: ReactionSpeciesCount,
      entries: Array<{ coefficient: number }>,
      side: string,
    ) => {
      if (count === ReactionSpeciesCount.NONE && entries.length > 0) {
        errors.push(`This reaction type has no ${side}s`);
      }
      if (count === ReactionSpeciesCount.ONE && entries.length > 1) {
        errors.push(`This reaction type has only one ${side}`);
      }
    };
    if (currentConfiguration.hasGasPhaseSpecies) {
      if (newReactants.length > 1) {
        errors.push("This reaction type has only one reactant");
      } else if (
        newReactants.length === 1 &&
        newReactants[0].coefficient !== 1
      ) {
        errors.push("The gas-phase reactant must have a coefficient of 1");
      }
    } else {
      checkCount(currentConfiguration.reactantCount, newReactants, "reactant");
    }
    checkCount(currentConfiguration.productCount, newProducts, "product");

    const phaseErrors = errors.map((error) => {
      const match = /^Unknown species: (.*?)(?: \(did you mean .*\?\))?$/.exec(
        error,
      );
      if (!selectedPhase || !match) {
        return error;
      }
      const knownSpecies = family.species.find(
        (species) => species.name.toLowerCase() === match[1].toLowerCase(),
      );
      return knownSpecies
        ? `Species ${knownSpecies.name} is not in the selected gas phase`
        : error;
    });

    return {
      reactants: newReactants,
      products: newProducts,
      errors: phaseErrors,
    };
  };

  // Applies the equation field to the rows. With errors, the rows do not
  // change, and the field keeps the text of the user.
  const applyEquationDraft = () => {
    if (equationDraft === null) {
      return;
    }
    const result = readEquation(equationDraft);
    setEquationErrors(result.errors);
    if (result.errors.length > 0) {
      return;
    }
    if (currentConfiguration.hasGasPhaseSpecies) {
      changeReactionProperties({
        gasPhaseSpeciesId: result.reactants[0]?.speciesId,
        reactants: [],
        products: result.products,
      });
    } else {
      changeReactionProperties({
        reactants: result.reactants,
        products: result.products,
      });
    }
    setEquationDraft(null);
    setSpeciesVersion((version) => version + 1);
  };

  const handleUpdateReaction = () => {
    if (!modifiedReaction) {
      setErrorMessage("Reaction is undefined");
      setShowAlert(true);
      return;
    }

    if (family.phases.length > 0 && !selectedPhase) {
      setErrorMessage("Select a gas phase for this reaction");
      setShowAlert(true);
      return;
    }

    // An equation that the user did not apply yet is part of the save.
    let reactionToSave = modifiedReaction;
    if (equationDraft !== null) {
      const result = readEquation(equationDraft);
      if (result.errors.length > 0) {
        setEquationErrors(result.errors);
        setErrorMessage("Correct the equation before you save the reaction");
        setShowAlert(true);
        return;
      }
      reactionToSave = {
        ...modifiedReaction,
        ...(currentConfiguration.hasGasPhaseSpecies
          ? {
              gasPhaseSpeciesId: result.reactants[0]?.speciesId,
              reactants: [],
              products: result.products,
            }
          : {
              reactants: result.reactants,
              products: result.products,
            }),
      };
    }

    // Save the branch that the lists show, so that the export keeps each
    // product in its branch.
    if (productBranches.length > 0) {
      reactionToSave = {
        ...reactionToSave,
        products: reactionToSave.products.map((product) => ({
          ...product,
          branch: branchOf(product),
        })),
      };
    }

    for (const reactant of reactionToSave.reactants) {
      if (reactant.coefficient <= 0) {
        setErrorMessage(
          "Coefficient for reactants must be a finite positive number",
        );
        setShowAlert(true);
        return;
      }
    }

    for (const product of reactionToSave.products) {
      if (product.coefficient <= 0) {
        setErrorMessage(
          "Coefficient for products must be a finite positive number",
        );
        setShowAlert(true);
        return;
      }
    }

    const reactionSpeciesIds = [
      ...reactionToSave.reactants.map((entry) => entry.speciesId),
      ...reactionToSave.products.map((entry) => entry.speciesId),
      ...(reactionToSave.gasPhaseSpeciesId
        ? [reactionToSave.gasPhaseSpeciesId]
        : []),
    ];
    if (
      selectedPhase &&
      reactionSpeciesIds.some(
        (speciesId) => !selectedPhase.speciesIds.includes(speciesId),
      )
    ) {
      setErrorMessage(
        "All reactants and products must belong to the selected gas phase",
      );
      setShowAlert(true);
      return;
    }

    if (
      currentConfiguration.hasGasPhaseSpecies &&
      !reactionToSave.gasPhaseSpeciesId
    ) {
      setErrorMessage("This reaction type requires a gas phase species");
      setShowAlert(true);
      return;
    }

    onUpdate(reactionToSave, phaseSpeciesAdditions);
    onClose();
  };

  const reactants = modifiedReaction?.reactants ?? [];
  const products = modifiedReaction?.products ?? [];
  const hasSpecies =
    currentConfiguration.reactantCount !== ReactionSpeciesCount.NONE ||
    currentConfiguration.productCount !== ReactionSpeciesCount.NONE ||
    currentConfiguration.hasGasPhaseSpecies;

  // The lists of species under the equation field: the reactants, and the
  // products of each branch, or all products.
  const speciesLists: Array<
    Omit<SpeciesRowsProps, "family" | "version" | "availableSpecies"> & {
      key: string;
    }
  > = [];
  if (currentConfiguration.reactantCount !== ReactionSpeciesCount.NONE) {
    speciesLists.push({
      key: "reactants",
      title: "Reactants",
      entries: reactants,
      maxEntries:
        currentConfiguration.reactantCount === ReactionSpeciesCount.ONE
          ? 1
          : undefined,
      addLabel: "select-reaction-species",
      removeLabel: "Remove Species From Reactants",
      newEntry: (speciesId) => ({ speciesId, coefficient: 1 }),
      onChange: (entries) => changeReactionProperties({ reactants: entries }),
    });
  }
  if (productBranches.length > 0) {
    for (const branch of productBranches) {
      const title = `${branch.charAt(0).toUpperCase()}${branch.slice(1)} products`;
      speciesLists.push({
        key: branch,
        title,
        entries: products.filter((product) => branchOf(product) === branch),
        unavailable: products
          .filter((product) => branchOf(product) !== branch)
          .map((product) => product.speciesId),
        addLabel: `Add ${branch} product`,
        removeLabel: `Remove Species From ${title}`,
        newEntry: (speciesId) => ({ speciesId, coefficient: 1, branch }),
        onChange: (changed) =>
          changeReactionProperties({
            products: [
              ...products.filter((product) => branchOf(product) !== branch),
              ...changed.map((entry) => ({ ...entry, branch })),
            ],
          }),
      });
    }
  } else if (currentConfiguration.productCount !== ReactionSpeciesCount.NONE) {
    speciesLists.push({
      key: "products",
      title: "Products",
      entries: products,
      maxEntries:
        currentConfiguration.productCount === ReactionSpeciesCount.ONE
          ? 1
          : undefined,
      addLabel: "Select Reaction Species",
      removeLabel: "Remove Species From Products",
      newEntry: (speciesId) => withDefaultBranch({ speciesId, coefficient: 1 }),
      onChange: (entries) => changeReactionProperties({ products: entries }),
    });
  }
  const equationReactants =
    reactants.length > 0
      ? reactants
      : currentConfiguration.hasGasPhaseSpecies &&
          modifiedReaction?.gasPhaseSpeciesId
        ? [{ speciesId: modifiedReaction.gasPhaseSpeciesId, coefficient: 1 }]
        : [];
  const formattedEquation =
    productBranches.length > 0
      ? formatBranchedEquation(
          equationReactants,
          products,
          family.species,
          productBranches,
        )
      : formatEquation(equationReactants, products, family.species);

  // Gives the field of one reaction parameter. A parameter with a
  // concentration unit shows its value in the display units of the user. The
  // reaction keeps the SI value. The field of Ea or C shows the other one
  // below the field.
  const renderParameter = (key: string, attribute: ReactionAttribute) => {
    const activation = isActivationParameter(key) ? key : undefined;
    const attributes = modifiedReaction?.attributes ?? {};
    const order = parameterOrder(modifiedReaction?.type, key, reactants);
    const storedValue = activation
      ? activationValues(attributes)[activation]
      : attributes[key]?.value;
    const isNumber = typeof storedValue === "number";
    const shownValue = isNumber
      ? roundDisplayValue(
          toDisplayValue(storedValue, rateUnits, order),
        ).toString()
      : (storedValue?.toString() ?? "");
    const unitLabel =
      order === null ? attribute.units : rateUnitLabel(rateUnits, order);
    const otherText = activation && otherActivationText(attributes, activation);
    // A first-order value is the same in both units, so it needs no hint.
    const storedAsHint =
      isNumber && order !== null && order !== 1 && rateUnits !== "SI"
        ? `Stored as ${roundDisplayValue(storedValue)} ${rateUnitLabel("SI", order)}`
        : undefined;

    return (
      <TextField
        size="small"
        // The type, order, and units are in the key, because a change of one
        // of them changes the shown value but not the stored value.
        key={`${reaction?.id}-${key}-${modifiedReaction?.type}-${order}-${rateUnits}`}
        id={`${reaction?.id}-${key}`}
        label={attribute.name || key}
        helperText={otherText && `(${otherText})`}
        type="number"
        defaultValue={shownValue}
        sx={numberFieldSx}
        onWheel={blurOnWheel}
        InputProps={{
          endAdornment: (unitLabel || storedAsHint) && (
            <InputAdornment position="end" sx={{ fontSize: "0.8rem" }}>
              {unitLabel && <UnitText units={unitLabel} />}
              {storedAsHint && (
                <Tooltip title={storedAsHint}>
                  <InfoOutlinedIcon
                    fontSize="inherit"
                    color="action"
                    sx={{ marginLeft: 0.5 }}
                  />
                </Tooltip>
              )}
            </InputAdornment>
          ),
        }}
        onChange={(event) => {
          const num = Number.parseFloat(event.target.value);
          const empty = event.target.value.length === 0;
          if (!Number.isFinite(num) && !empty) {
            return;
          }
          if (activation) {
            // A reaction stores only one of Ea and C.
            changeReactionProperties({
              attributes: withActivationValue(
                attributes,
                activation,
                empty ? null : num,
              ),
            });
            return;
          }
          const modifiedAttributes = { ...attributes };
          if (empty) {
            delete modifiedAttributes[key];
          } else {
            modifiedAttributes[key] = {
              ...attribute,
              value: fromDisplayValue(num, rateUnits, order),
            };
          }
          changeReactionProperties({ attributes: modifiedAttributes });
        }}
      />
    );
  };

  const renderTaylorCoefficients = (
    key: string,
    attribute: ReactionAttribute,
  ) => {
    const coefficients = Array.isArray(modifiedReaction?.attributes[key]?.value)
      ? (modifiedReaction!.attributes[key].value as Array<number>)
      : [];
    const updateCoefficients = (newCoefficients: Array<number>) => {
      if (!modifiedReaction) {
        return;
      }
      changeReactionProperties({
        attributes: {
          ...modifiedReaction.attributes,
          [key]: { ...attribute, value: newCoefficients },
        },
      });
    };

    return (
      <Box key={`${reaction?.id}-${key}`} sx={{ gridColumn: "1 / -1" }}>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          <Typography color="textPrimary" variant="body2">
            Taylor Coefficients
          </Typography>
          <IconButton
            aria-label="Add Coefficient"
            color="primary"
            size="small"
            onClick={() => updateCoefficients([...coefficients, 0])}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </Box>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {coefficients.length === 0 && (
            <Typography color="textSecondary" variant="body2">
              None
            </Typography>
          )}
          {coefficients.map((coefficient, index) => (
            <TextField
              key={`${reaction?.id}-taylor-coefficient-${index}`}
              size="small"
              label={`Coefficient ${index + 1}`}
              type="number"
              value={coefficient}
              sx={{ ...numberFieldSx, width: "9em" }}
              onWheel={blurOnWheel}
              onChange={(event) => {
                const num = Number.parseFloat(event.target.value);
                if (Number.isFinite(num)) {
                  const updated = [...coefficients];
                  updated[index] = num;
                  updateCoefficients(updated);
                }
              }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={`Remove Taylor Coefficient ${index + 1}`}
                      color="error"
                      size="small"
                      edge="end"
                      onClick={() =>
                        updateCoefficients(
                          coefficients.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          ))}
        </Box>
      </Box>
    );
  };

  return (
    <div>
      <Modal open={open} onClose={onClose}>
        <Box
          sx={{
            ...modalStyle,
            width: "min(900px, 95vw)",
            minWidth: 0,
            maxHeight: "90%",
            rowGap: 1.5,
          }}
          role="menu"
        >
          <Typography color="textPrimary" variant="h6">
            Reaction Details
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
            <TextField
              size="small"
              sx={{ flex: "1 1 16em" }}
              id="reaction-name"
              label="Name"
              defaultValue={reaction?.name ?? ""}
              onChange={(event) => {
                changeReactionProperties({
                  name: event.target.value,
                });
              }}
            />
            <Autocomplete
              size="small"
              sx={{ flex: "1 1 14em" }}
              id="reaction-type"
              defaultValue={reaction?.type ?? "NONE"}
              getOptionLabel={(option) => reactionTypeToString(option)}
              options={[...supportedReactionTypes].sort()}
              renderInput={(params) => (
                <TextField {...params} label="Reaction Type" />
              )}
              onChange={(_: any, newValue: string | null) => {
                const reactionType = newValue as ReactionTypeName;
                const attributes = getReactionAttributes(reactionType);

                changeReactionProperties({
                  type: reactionType as ReactionTypeName,
                  attributes,
                });

                setDefaultAttributes(attributes);

                const configuration = getReactionConfiguration(reactionType);
                setCurrentConfiguration(configuration);
              }}
            />
          </Box>
          <TextField
            size="small"
            fullWidth
            id="reaction-description"
            label="Description"
            defaultValue={reaction?.description ?? ""}
            multiline
            maxRows={4}
            onChange={(event) => {
              changeReactionProperties({
                description: event.target.value,
              });
            }}
          />
          {/* The field shows also when the family has no phases, so that the
              user can see that the reaction needs one. */}
          <TextField
            select
            size="small"
            fullWidth
            data-testid="reaction-gas-phase-select"
            required
            disabled={family.phases.length === 0}
            label="Gas Phase"
            value={modifiedReaction?.gasPhaseId ?? ""}
            helperText={
              family.phases.length === 0
                ? "This family has no phases. Add a phase in the Phases section first."
                : "Reactants and products must belong to this gas phase."
            }
            onChange={(event) => {
              const phaseId = event.target.value as UUID;
              const phase = family.phases.find(
                (option) => option.id === phaseId,
              );
              if (!phase) {
                return;
              }
              const targetSpecies = new Set([
                ...phase.speciesIds,
                ...phaseSpeciesAdditions
                  .filter((addition) => addition.phaseId === phase.id)
                  .flatMap((addition) => addition.speciesIds),
              ]);
              const reactionSpecies = new Set([
                ...(modifiedReaction?.reactants ?? []).map(
                  (entry) => entry.speciesId,
                ),
                ...(modifiedReaction?.products ?? []).map(
                  (entry) => entry.speciesId,
                ),
                ...(modifiedReaction?.gasPhaseSpeciesId
                  ? [modifiedReaction.gasPhaseSpeciesId]
                  : []),
              ]);
              const missingSpeciesIds = [...reactionSpecies].filter(
                (speciesId) => !targetSpecies.has(speciesId),
              );

              if (missingSpeciesIds.length > 0) {
                setPendingPhaseChange({ phaseId, missingSpeciesIds });
                return;
              }

              setPhaseSpeciesAdditions((additions) =>
                additions.filter((addition) => addition.phaseId === phaseId),
              );
              changeReactionPhase(phaseId);
            }}
          >
            {family.phases.map((phase) => (
              <MenuItem key={phase.id} value={phase.id}>
                {phase.name || "<No Name>"}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            fullWidth
            data-testid="reaction-group-select"
            disabled={(family.reactionGroups ?? []).length === 0}
            label="Group"
            value={modifiedReaction?.reactionGroupId ?? ""}
            helperText={
              (family.reactionGroups ?? []).length === 0
                ? "This family has no reaction groups. Add a group in the Groups section first."
                : undefined
            }
            onChange={(event) =>
              changeReactionProperties({
                reactionGroupId: (event.target.value as UUID) || undefined,
              })
            }
          >
            <MenuItem value="">
              <em>No group</em>
            </MenuItem>
            {sortGroups(family.reactionGroups ?? []).map((group) => (
              <MenuItem key={group.id} value={group.id}>
                {group.name}
              </MenuItem>
            ))}
          </TextField>
          {currentConfiguration.hasGasPhaseSpecies && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
              <Box sx={{ flex: "1 1 14em" }}>
                <SingleSpeciesSelect
                  label="Gas Phase Species"
                  speciesId={modifiedReaction?.gasPhaseSpeciesId}
                  species={availableSpecies}
                  allSpecies={family.species}
                  onChange={(speciesId) => {
                    changeReactionProperties({
                      gasPhaseSpeciesId: speciesId,
                    });
                    setEquationDraft(null);
                    setEquationErrors([]);
                  }}
                />
              </Box>
            </Box>
          )}
          {hasSpecies && (
            <TextField
              size="small"
              fullWidth
              label={
                productBranches.length > 0
                  ? `Equation (${productBranches.join(" | ")})`
                  : "Equation"
              }
              placeholder={
                productBranches.length > 0
                  ? "NO + RO2 -> NO2 + RO | RONO2"
                  : currentConfiguration.hasGasPhaseSpecies
                    ? "N2O5 -> 2 HNO3"
                    : "2 NO2 + OH -> HNO3"
              }
              value={equationDraft ?? formattedEquation}
              error={equationErrors.length > 0}
              helperText={
                equationErrors.length > 0
                  ? equationErrors.join(". ")
                  : undefined
              }
              onChange={(event) => setEquationDraft(event.target.value)}
              onBlur={applyEquationDraft}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyEquationDraft();
                }
              }}
            />
          )}
          {hasSpecies && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: `repeat(${Math.max(speciesLists.length, 2)}, 1fr)`,
                },
                columnGap: 3,
                rowGap: 1.5,
              }}
            >
              {speciesLists.map(({ key, ...list }) => (
                <SpeciesRows
                  key={key}
                  {...list}
                  family={family}
                  availableSpecies={availableSpecies}
                  version={speciesVersion}
                />
              ))}
            </Box>
          )}
          <Typography color="textPrimary" variant="subtitle2">
            Parameters
          </Typography>
          {Object.keys(defaultAttributes).length === 0 ? (
            <Typography color="textSecondary" variant="body2">
              None
            </Typography>
          ) : (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(15em, 1fr))",
                columnGap: 1.5,
                rowGap: 2,
              }}
            >
              {Object.entries(defaultAttributes)
                .filter(([key]) => showsAttribute(key, activationParameter))
                .map(([key, attribute]) =>
                  key === "taylorCoefficients"
                    ? renderTaylorCoefficients(key, attribute)
                    : renderParameter(key, attribute),
                )}
            </Box>
          )}
          {modifiedReaction?.type &&
            modifiedReaction.type in reactionTypeDocs && (
              <RateConstantFormula type={modifiedReaction.type} />
            )}
          <OtherPropertiesField
            noun="reaction"
            item={
              modifiedReaction?.type === "PHOTOLYSIS"
                ? "photolysis"
                : "reaction"
            }
            properties={modifiedReaction?.otherProperties}
            onChange={(otherProperties) =>
              changeReactionProperties({ otherProperties })
            }
          />
          <Box
            sx={{
              display: "flex",
              justifyContent: "flex-end",
              columnGap: 1,
              paddingTop: 1,
            }}
          >
            <Button
              aria-label="Cancel Edit"
              variant="outlined"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              aria-label="Done editing reaction."
              data-testid="save-reaction-changes"
              color="primary"
              variant="contained"
              onClick={handleUpdateReaction}
            >
              Done
            </Button>
          </Box>
        </Box>
      </Modal>
      <Dialog
        open={pendingPhaseChange !== null}
        onClose={() => setPendingPhaseChange(null)}
        aria-labelledby="phase-change-dialog-title"
      >
        <DialogTitle id="phase-change-dialog-title">
          Add reaction species to phase?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {pendingPhaseChange &&
              (() => {
                const targetPhase = family.phases.find(
                  (p) => p.id === pendingPhaseChange.phaseId,
                );
                const targetPhaseName = targetPhase?.name || "<No Name>";
                const missingSpecies = pendingPhaseChange.missingSpeciesIds
                  .map(
                    (speciesId) =>
                      family.species.find((species) => species.id === speciesId)
                        ?.name ?? "<No Name>",
                  )
                  .join(", ");
                const countText =
                  pendingPhaseChange.missingSpeciesIds.length === 1
                    ? "this species"
                    : "these species";
                return `The selected gas phase "${targetPhaseName}" does not contain ${missingSpecies}. Add ${countText} to "${targetPhaseName}" to change the reaction phase?`;
              })()}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setPendingPhaseChange(null)}
            data-testid="cancel-phase-change"
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (pendingPhaseChange) {
                const targetPhase = family.phases.find(
                  (p) => p.id === pendingPhaseChange.phaseId,
                );
                const targetSpecies = new Set([
                  ...(targetPhase?.speciesIds ?? []),
                  ...phaseSpeciesAdditions
                    .filter((addition) => addition.phaseId === targetPhase?.id)
                    .flatMap((addition) => addition.speciesIds),
                ]);

                const nextProperties: Partial<Reaction> = {
                  gasPhaseId: pendingPhaseChange.phaseId,
                };
                if (
                  modifiedReaction?.gasPhaseSpeciesId &&
                  !targetSpecies.has(modifiedReaction.gasPhaseSpeciesId)
                ) {
                  nextProperties.gasPhaseSpeciesId = undefined;
                }
                if (modifiedReaction?.reactants) {
                  nextProperties.reactants = modifiedReaction.reactants.filter(
                    (entry) => targetSpecies.has(entry.speciesId),
                  );
                }
                if (modifiedReaction?.products) {
                  nextProperties.products = modifiedReaction.products.filter(
                    (entry) => targetSpecies.has(entry.speciesId),
                  );
                }
                changeReactionProperties(nextProperties);
                setEquationDraft(null);
                setEquationErrors([]);
                setSpeciesVersion((v) => v + 1);
                setPendingPhaseChange(null);
              }
            }}
            color="warning"
            data-testid="switch-anyways-gas-phase"
          >
            Switch Anyways
          </Button>
          <Button
            onClick={confirmPhaseChange}
            variant="contained"
            data-testid="add-reaction-species-to-phase"
          >
            Add species and change phase
          </Button>
        </DialogActions>
      </Dialog>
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
          {errorMessage}
        </Alert>
      </Snackbar>
    </div>
  );
};
