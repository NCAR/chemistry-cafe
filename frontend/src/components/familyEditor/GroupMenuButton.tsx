import { useState } from "react";
import { Button, Divider, Menu, MenuItem } from "@mui/material";
import { UUID } from "crypto";
import { ReactionGroup, SpeciesGroup } from "../../types/chemistryModels";
import { sortGroups } from "../../helpers/groups";

type GroupMenuButtonProps = {
  /** The text of the button, for example "Add to group". */
  label: string;
  testId: string;
  /** The groups in the menu. */
  groups: Array<SpeciesGroup | ReactionGroup>;
  /** True when no rows are selected. */
  disabled?: boolean;
  /** The tooltip of the button when the family has no groups. */
  emptyTitle: string;
  /**
   * With it, the menu has a last item with this text, for example "No group".
   * The item gives undefined to onSelect.
   */
  noGroupLabel?: string;
  /** Saves the change for the selected group. */
  onSelect: (groupId: UUID | undefined) => void;
};

/**
 * A button that opens a menu of groups. The table views use it to put the
 * selected rows into a group, or to take them out of one.
 */
export const GroupMenuButton = ({
  label,
  testId,
  groups,
  disabled,
  emptyTitle,
  noGroupLabel,
  onSelect,
}: GroupMenuButtonProps) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const hasItems = groups.length > 0 || noGroupLabel !== undefined;

  const select = (groupId: UUID | undefined) => {
    setAnchorEl(null);
    onSelect(groupId);
  };

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        data-testid={testId}
        disabled={disabled || !hasItems}
        title={groups.length === 0 ? emptyTitle : undefined}
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        {label}
      </Button>
      <Menu
        open={anchorEl !== null}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
      >
        {sortGroups(groups).map((group) => (
          <MenuItem key={group.id} onClick={() => select(group.id)}>
            {group.name}
          </MenuItem>
        ))}
        {noGroupLabel !== undefined && groups.length > 0 && <Divider />}
        {noGroupLabel !== undefined && (
          <MenuItem onClick={() => select(undefined)}>{noGroupLabel}</MenuItem>
        )}
      </Menu>
    </>
  );
};
