import { SvgIcon, SvgIconProps } from "@mui/material";

// The "download" and "upload" icons of Material Symbols (Outlined, weight 400),
// an arrow and an open tray. @mui/icons-material follows the older Material
// Icons set, which does not have them. Material Symbols are Apache 2.0.

/** An arrow down into an open tray. */
export const DownloadTrayIcon = (props: SvgIconProps) => (
  <SvgIcon viewBox="0 -960 960 960" {...props}>
    <path d="M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z" />
  </SvgIcon>
);

/** An arrow up out of an open tray. */
export const UploadTrayIcon = (props: SvgIconProps) => (
  <SvgIcon viewBox="0 -960 960 960" {...props}>
    <path d="M440-320v-326L336-542l-56-58 200-200 200 200-56 58-104-104v326h-80ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z" />
  </SvgIcon>
);
