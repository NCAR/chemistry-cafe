import { afterEach, describe, expect, it, vi } from "vitest";
import * as YAML from "yaml";
import JSZip from "jszip";
import {
  EXPORT_FORMATS,
  exportFileName,
  getExportFormat,
} from "../src/exportFormats/registry";
import { EXPORT_FORMAT_GROUPS } from "../src/exportFormats/types";
import { downloadBlob } from "../src/exportFormats/shared/files";
import { Family, Mechanism } from "../src/types/chemistryModels";

// jsdom does not implement Blob.text().
const readText = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

const mechanism: Mechanism = {
  id: "mechanism",
  name: "Chapman",
  description: null,
  familyId: "family",
  speciesIds: ["species-a"],
  reactionIds: [],
  phaseIds: ["phase-gas"],
};

const family: Family = {
  id: "family",
  name: "Test Family",
  description: "",
  isPublic: false,
  owner: null,
  mechanisms: [mechanism],
  species: [
    {
      id: "species-a",
      name: "A",
      description: null,
      familyId: "family",
      attributes: {},
    },
  ],
  reactions: [],
  phases: [
    {
      id: "phase-gas",
      name: "gas",
      description: null,
      familyId: "family",
      speciesIds: ["species-a"],
      attributes: {},
    },
  ],
} as unknown as Family;

describe("EXPORT_FORMATS", () => {
  it("has unique IDs and a known group for each format", () => {
    const ids = EXPORT_FORMATS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const format of EXPORT_FORMATS) {
      expect(EXPORT_FORMAT_GROUPS).toContain(format.group);
    }
  });

  it("writes the verification metadata in the JSON and YAML files", async () => {
    const metadata = { versionName: "v1" };
    const json = JSON.parse(
      await readText(
        await getExportFormat("json").write(
          { mechanism, family, metadata },
          "Chapman",
        ),
      ),
    );
    const yaml = YAML.parse(
      await readText(
        await getExportFormat("yaml").write(
          { mechanism, family, metadata },
          "Chapman",
        ),
      ),
    );
    expect(json.name).toBe("Chapman");
    expect(json.verification).toEqual(metadata);
    expect(yaml.name).toBe("Chapman");
    expect(yaml.verification).toEqual(metadata);
  });

  it("writes the MusicBox configuration as a JSON file", async () => {
    const format = getExportFormat("musicbox");
    const blob = await format.write({ mechanism, family }, "Chapman");
    const config = JSON.parse(await readText(blob));
    expect(config["box model options"].grid).toBe("box");
  });
});

describe("LaTeX format", () => {
  it("writes a .tex document", async () => {
    const text = await readText(
      await getExportFormat("latex").write({ mechanism, family }, "Chapman"),
    );
    expect(text).toMatch(/^\\documentclass\{article\}/);
    expect(exportFileName("Chapman", getExportFormat("latex"))).toBe(
      "Chapman.tex",
    );
  });
});

describe("KPP formats", () => {
  it("put the KPP files with the base name in a .zip file", async () => {
    for (const id of ["kpp", "wrf", "boxmox"]) {
      const format = getExportFormat(id);
      expect(format.group).toBe("Other formats");
      const blob = await format.write({ mechanism, family }, "Chapman");
      const zip = await JSZip.loadAsync(blob);
      expect(Object.keys(zip.files)).toContain("Chapman.eqn");
      expect(Object.keys(zip.files)).toContain("Chapman.spc");
      expect(Object.keys(zip.files)).toContain("Chapman.def");
    }
  });
});

describe("CESM format", () => {
  it("puts the CESM files with the base name in a .zip file", async () => {
    const format = getExportFormat("cesm");
    expect(format.group).toBe("Other formats");
    const zip = await JSZip.loadAsync(
      await format.write({ mechanism, family }, "Chapman"),
    );
    expect(Object.keys(zip.files)).toContain("Chapman.in");
    expect(Object.keys(zip.files)).toContain("Chapman.species");
  });
});

describe("getExportFormat", () => {
  it("throws for an unknown ID", () => {
    expect(() => getExportFormat("unknown")).toThrow(/unknown/);
  });
});

describe("exportFileName", () => {
  it("adds the extension of the format", () => {
    expect(exportFileName("Chapman", getExportFormat("yaml"))).toBe(
      "Chapman.yml",
    );
    expect(exportFileName("Chapman", getExportFormat("musicbox"))).toBe(
      "Chapman.musicbox.json",
    );
  });
});

describe("downloadBlob", () => {
  afterEach(() => vi.restoreAllMocks());

  it("clicks a link with the file name and removes the link", () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe("mechanism.json");
        expect(this.isConnected).toBe(true);
      });
    downloadBlob(new Blob(["{}"]), "mechanism.json");
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
