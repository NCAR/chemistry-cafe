import {
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { UUID } from "crypto";
import { Mechanism } from "../../types/chemistryModels";

type ReactionMechanismsTableProps = {
  /** The mechanisms that the user can change. */
  mechanisms: Array<Mechanism>;
  /** The mechanisms that have the reaction. */
  memberIds: ReadonlySet<string>;
  onChange: (mechanismId: UUID, isMember: boolean) => void;
};

/**
 * Shows the mechanisms of the family. A check box puts the reaction in a
 * mechanism or takes it out.
 */
export const ReactionMechanismsTable = ({
  mechanisms,
  memberIds,
  onChange,
}: ReactionMechanismsTableProps) => {
  if (mechanisms.length === 0) {
    return (
      <Typography color="textSecondary" variant="body2">
        This family has no mechanisms.
      </Typography>
    );
  }
  const sorted = [...mechanisms].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
  return (
    <TableContainer sx={{ maxHeight: "50vh" }}>
      <Table size="small" stickyHeader data-testid="reaction-mechanisms-table">
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox">In</TableCell>
            <TableCell>Mechanism</TableCell>
            <TableCell align="right">Reactions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sorted.map((mechanism) => {
            const name = mechanism.name || "<No Name>";
            return (
              <TableRow key={mechanism.id} hover>
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={memberIds.has(mechanism.id)}
                    onChange={(event) =>
                      onChange(mechanism.id, event.target.checked)
                    }
                    inputProps={{ "aria-label": `In ${name}` }}
                  />
                </TableCell>
                <TableCell>{name}</TableCell>
                <TableCell align="right">
                  {mechanism.reactionIds.length}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
