import { Box, Button, Chip, SxProps, Theme, Typography } from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFileOutlined";
import React, { useState } from "react";
import { ImportResult, importMechanismFiles } from "../helpers/serialization";

type FileUploadProps = {
  /** Called with the import result, or with null and the error message */
  onFileParse: (result: ImportResult | null, error?: string) => void;
  sx?: SxProps<Theme>;
};

const ACCEPT = [
  ".json",
  ".yml",
  ".yaml",
  ".zip",
  "application/json",
  "application/yaml",
  "application/zip",
].join(",");

/**
 * A drop zone for the files of a mechanism configuration. The user drops the
 * files on it or selects them with the button. The input is hidden, but it
 * stays in the page for the label and for the tests.
 */
const FileUpload: React.FC<FileUploadProps> = ({ onFileParse, sx }) => {
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState<boolean>(false);

  const readFiles = async (files: File[]): Promise<void> => {
    if (files.length === 0) {
      console.info("Cancelled file upload");
      return;
    }
    setFileNames(files.map((f) => f.name));
    try {
      onFileParse(await importMechanismFiles(files));
    } catch (err) {
      console.error(err);
      onFileParse(null, err instanceof Error ? err.message : String(err));
    }
  };

  const onDrop = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragOver(false);
    readFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <Box
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      data-testid="file-drop-zone"
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 1,
        px: 2,
        py: 3,
        border: 2,
        borderStyle: "dashed",
        borderRadius: 2,
        borderColor: dragOver ? "primary.main" : "divider",
        bgcolor: dragOver ? "action.hover" : "transparent",
        textAlign: "center",
        transition: "border-color 120ms, background-color 120ms",
        ...sx,
      }}
    >
      <CloudUploadIcon
        color={dragOver ? "primary" : "action"}
        sx={{ fontSize: 40 }}
      />
      <Typography variant="body2" id="file-upload-label">
        Drop a mechanism configuration here, or
      </Typography>
      <Button
        component="label"
        variant={fileNames.length ? "outlined" : "contained"}
        size="small"
        sx={{ textTransform: "none" }}
      >
        {fileNames.length ? "Choose other files" : "Choose files"}
        <Box
          component="input"
          type="file"
          accept={ACCEPT}
          multiple
          aria-labelledby="file-upload-label"
          aria-label="Upload mechanism file"
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            readFiles(Array.from(event.target.files ?? []))
          }
          sx={{
            // Hidden, but still in the page.
            position: "absolute",
            width: "1px",
            height: "1px",
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
          }}
        />
      </Button>
      <Typography variant="caption" color="text.secondary">
        One JSON or YAML file, all the files of a configuration, or a .zip file
      </Typography>
      {fileNames.length > 0 && (
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 0.5,
          }}
        >
          {fileNames.map((name) => (
            <Chip
              key={name}
              size="small"
              icon={<InsertDriveFileIcon />}
              label={name}
            />
          ))}
        </Box>
      )}
    </Box>
  );
};

export default FileUpload;
