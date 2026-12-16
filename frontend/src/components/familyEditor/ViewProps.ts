import { UUID } from "crypto";
import { Family } from "../../types/chemistryModels";

export type ViewProps = {
  family: Family;
  updateFamily: (family: Family) => void;
  readOnly?: boolean;
  /** True when the user can read the change history of the family. */
  canViewHistory?: boolean;
  /** Shows an error message to the user, for example a failed import. */
  onError?: (message: string) => void;
  /** Shows a success message to the user, for example the result of an import. */
  onSuccess?: (message: string) => void;
  /** Opens a mechanism of the family. */
  onOpenMechanism?: (mechanismId: UUID) => void;
};
