import { Mechanism, VerifiedMechanismVersion } from "../types/chemistryModels";

/**
 * Gives the verified versions of a mechanism, archived versions included. A
 * version belongs to the mechanism when it is a frozen copy of the mechanism,
 * or of the mechanism that the mechanism was copied from.
 */
export const versionsOfMechanism = (
  versions: Array<VerifiedMechanismVersion>,
  mechanism: Pick<Mechanism, "id" | "sourceObjectId">,
): Array<VerifiedMechanismVersion> =>
  versions.filter(
    (v) =>
      v.sourceMechanismId === mechanism.id ||
      v.mechanismId === mechanism.id ||
      (!!mechanism.sourceObjectId &&
        (v.sourceMechanismId === mechanism.sourceObjectId ||
          v.mechanismId === mechanism.sourceObjectId)),
  );
