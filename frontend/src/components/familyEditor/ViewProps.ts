import { Family } from "../../types/chemistryModels";

export type ViewProps = {
  family: Family;
  updateFamily: (family: Family) => void;
  readOnly?: boolean;
  /** True when the user can read the change history of the family. */
  canViewHistory?: boolean;
};
