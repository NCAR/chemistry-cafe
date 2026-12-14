import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JSZip from "jszip";
import {
  ImportMechanismDialog,
  ImportOutcome,
  summarizeRows,
} from "../src/components/ImportMechanismDialog";
import { deserializeMechanism } from "../src/helpers/musicaAdapter";
import { Family } from "../src/types/chemistryModels";

// jsdom does not implement File.text() and File.arrayBuffer(), which the
// import uses to read the files. The buffer of the jsdom FileReader comes from
// another realm, which JSZip does not accept, so the bytes are copied.
const read = (file: Blob, as: "text" | "buffer") =>
  new Promise<any>((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(
        as === "text"
          ? reader.result
          : Uint8Array.from(new Uint8Array(reader.result as ArrayBuffer))
              .buffer,
      );
    if (as === "text") reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  });
if (!File.prototype.text) {
  File.prototype.text = function (this: File) {
    return read(this, "text");
  };
}
if (!File.prototype.arrayBuffer) {
  File.prototype.arrayBuffer = function (this: File) {
    return read(this, "buffer");
  };
}

const json = (name: string, contents: object | Array<object>) =>
  new File([JSON.stringify(contents)], name, { type: "application/json" });

const zip = async (files: Record<string, object>) => {
  const archive = new JSZip();
  for (const [path, contents] of Object.entries(files)) {
    archive.file(path, JSON.stringify(contents));
  }
  archive.file("__MACOSX/._config.json", "not a configuration");
  const blob = await archive.generateAsync({ type: "uint8array" });
  return new File([blob], "mechanism.zip", { type: "application/zip" });
};

const reaction = {
  type: "ARRHENIUS",
  name: "R1",
  reactants: [{ name: "A" }],
  products: [{ name: "B" }],
  "gas phase": "gas",
};

/** The family "Target" with A, B and the reaction R1. */
const target: Family = {
  ...deserializeMechanism({
    version: "1.0.0",
    name: "Base",
    species: [{ name: "A" }, { name: "B" }],
    phases: [{ name: "gas", species: [{ name: "A" }, { name: "B" }] }],
    reactions: [reaction],
  }),
  name: "Target",
};

const validFile = () =>
  json("mechanism.json", {
    version: "1.0.0",
    name: "Valid",
    species: [{ name: "A" }, { name: "B" }, { name: "C" }],
    phases: [
      { name: "gas", species: [{ name: "A" }, { name: "B" }, { name: "C" }] },
    ],
    reactions: [
      reaction,
      { ...reaction, name: "R2", products: [{ name: "C" }] },
    ],
  });

const renderDialog = (
  props: Partial<React.ComponentProps<typeof ImportMechanismDialog>> = {},
) => {
  const onImport = vi.fn<(outcome: ImportOutcome) => void>();
  const loadFamily = vi.fn(async () => target);
  render(
    <ImportMechanismDialog
      open
      onClose={vi.fn()}
      families={[]}
      loadFamily={loadFamily}
      onImport={onImport}
      {...props}
    />,
  );
  return { onImport, loadFamily };
};

const upload = async (...files: Array<File>) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  await userEvent.upload(input, files);
};

const findFound = () =>
  screen.findByTestId("import-found", {}, { timeout: 5000 });

const importButton = () => screen.getByTestId("import-submit");

describe("ImportMechanismDialog", () => {
  afterEach(cleanup);

  it("imports a valid file into a new family with the name of the mechanism", async () => {
    const { onImport } = renderDialog();
    await upload(validFile());

    expect(await findFound()).toHaveTextContent(
      'Found the mechanism "Valid" with 3 species and 2 reactions.',
    );
    expect(screen.queryByTestId("import-problems")).toBeNull();
    expect(screen.getByTestId("import-new-name")).toHaveValue("Valid");
    expect(
      screen.getByText("Makes a draft family in this browser."),
    ).toBeTruthy();

    fireEvent.change(screen.getByTestId("import-new-name"), {
      target: { value: "My family" },
    });
    fireEvent.click(importButton());

    const outcome = onImport.mock.calls[0][0];
    expect(outcome.kind).toBe("new");
    if (outcome.kind !== "new") return;
    expect(outcome.family.name).toBe("My family");
    expect(outcome.family.mechanisms[0].name).toBe("Valid");
  });

  it("reads a file that the user drops and shows its name", async () => {
    renderDialog();
    fireEvent.drop(screen.getByTestId("file-drop-zone"), {
      dataTransfer: { files: [validFile()] },
    });

    expect(await findFound()).toHaveTextContent('"Valid"');
    expect(screen.getByText("mechanism.json")).toBeTruthy();
    expect(screen.getByText("Choose other files")).toBeTruthy();
  });

  it("takes the name of a new file, but keeps a name that the user typed", async () => {
    renderDialog();
    const named = (name: string) =>
      json(`${name}.json`, {
        version: "1.0.0",
        name,
        species: [{ name: "A" }],
        phases: [{ name: "gas", species: [{ name: "A" }] }],
        reactions: [],
      });
    const nameField = () => screen.getByTestId("import-new-name");

    await upload(named("First"));
    await waitFor(() => expect(nameField()).toHaveValue("First"));
    await upload(named("Second"));
    await waitFor(() => expect(nameField()).toHaveValue("Second"));

    fireEvent.change(nameField(), { target: { value: "Mine" } });
    await upload(named("Third"));
    expect(await findFound()).toHaveTextContent('"Third"');
    expect(nameField()).toHaveValue("Mine");
  });

  it("lists the problems of a file and the species that it does not define", async () => {
    const { onImport } = renderDialog();
    await upload(
      json("mechanism.json", {
        version: "1.0.0",
        name: "Partial",
        species: [{ name: "A" }],
        phases: [{ name: "gas", species: [{ name: "A" }, { name: "B" }] }],
        reactions: [reaction, { type: "NOT_A_TYPE" }],
      }),
    );

    expect(await findFound()).toHaveTextContent("2 species and 1 reactions");
    const problems = screen.getByTestId("import-problems");
    expect(problems).toHaveTextContent(
      /Unknown species name 'B' found in 'gas' phase/,
    );
    expect(problems).toHaveTextContent(/NOT_A_TYPE/);
    expect(screen.getByTestId("import-preview")).toHaveTextContent(
      "The file uses this species but does not define it.",
    );

    fireEvent.click(importButton());
    const outcome = onImport.mock.calls[0][0];
    if (outcome.kind !== "new") throw new Error("Expected a new family");
    const b = outcome.family.species.find((s) => s.name === "B")!;
    expect(outcome.family.reactions[0].products[0].speciesId).toBe(b.id);
  });

  it("previews an import into a family and gives the selected mode", async () => {
    const { onImport, loadFamily } = renderDialog({
      families: [{ id: target.id, name: "Target" }],
      initialTarget: target.id,
    });
    await waitFor(() => expect(loadFamily).toHaveBeenCalledWith(target.id));
    await upload(validFile());
    await findFound();

    const preview = await screen.findByTestId("import-preview");
    expect(
      within(preview).getByText("Existing species").previousSibling,
    ).toHaveTextContent("2");
    expect(
      within(preview).getByText("New reactions").previousSibling,
    ).toHaveTextContent("1");
    expect(preview).toHaveTextContent("Already in Target");

    fireEvent.click(
      within(screen.getByTestId("import-mode-replace")).getByRole("radio"),
    );
    expect(within(preview).getAllByText("Replace").length).toBeGreaterThan(0);

    fireEvent.click(importButton());
    expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "existing",
        familyId: target.id,
        mode: "replace",
      }),
    );
  });

  it("imports a configuration from a zip file", async () => {
    renderDialog();
    await upload(
      await zip({
        "chapman/mechanism.json": {
          version: "1.1.0",
          name: "Zipped",
          species: { files: ["species.json"] },
          phases: [{ name: "gas", species: [{ name: "A" }, { name: "B" }] }],
          reactions: [reaction],
        },
        "chapman/species.json": [{ name: "A" }, { name: "B" }],
      }),
    );

    expect(await findFound()).toHaveTextContent('"Zipped" with 2 species');
  });

  it("shows an error when no file is a configuration", async () => {
    renderDialog();
    await upload(json("notes.json", { title: "not a configuration" }));

    expect(
      await screen.findByText(/has no entry point/, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it("shows the error when the parser cannot read the configuration", async () => {
    renderDialog();
    await upload(json("mechanism.json", { version: "9.0.0" }));

    expect(
      await screen.findByText(
        /Unsupported version number/,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/musica_parse_tmp/)).not.toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it("selects a new family when the initial target is new", () => {
    renderDialog({
      families: [{ id: target.id, name: "Target" }],
      initialTarget: "new",
    });
    expect(
      within(screen.getByTestId("import-target-new")).getByRole("radio"),
    ).toBeChecked();
  });

  it("disables the family choice when the user can edit no family", () => {
    renderDialog();
    expect(
      within(screen.getByTestId("import-target-family")).getByRole("radio"),
    ).toBeDisabled();
    expect(
      within(screen.getByTestId("import-target-new")).getByRole("radio"),
    ).toBeChecked();
  });
});

describe("summarizeRows", () => {
  it("puts rows with the same result together and shortens long lists", () => {
    const rows = summarizeRows(
      ["A", "B", "C", "D", "E"].map((name) => ({
        kind: "Species" as const,
        name,
        result: "new" as const,
      })),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("A, B, C and 2 more");
  });
});
