import { useState } from "react";
import { Button, ButtonProps, Menu, MenuItem } from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import { StartFromTarget } from "../../helpers/startFromVersion";

export type StartFromVersionMenuProps = {
  /** Shows "New mechanism in this family". Only users that can edit the family see it. */
  canAddToFamily: boolean;
  onSelect: (target: StartFromTarget) => void;
  /** The text of the button. */
  label?: string;
  color?: ButtonProps["color"];
  variant?: ButtonProps["variant"];
};

/**
 * A button that copies a mechanism or a verified version into a new
 * mechanism of the same family, or into a new draft family.
 */
export const StartFromVersionMenu = ({
  canAddToFamily,
  onSelect,
  label = "Start from this version",
  color = "primary",
  variant = "text",
}: StartFromVersionMenuProps) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const select = (target: StartFromTarget) => {
    setAnchor(null);
    onSelect(target);
  };
  return (
    <>
      <Button
        size="small"
        color={color}
        variant={variant}
        endIcon={<ArrowDropDownIcon />}
        aria-haspopup="menu"
        onClick={(e) => setAnchor(e.currentTarget)}
      >
        {label}
      </Button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
      >
        {canAddToFamily && (
          <MenuItem onClick={() => select("family")}>
            New mechanism in this family
          </MenuItem>
        )}
        <MenuItem onClick={() => select("new")}>New draft family</MenuItem>
      </Menu>
    </>
  );
};
