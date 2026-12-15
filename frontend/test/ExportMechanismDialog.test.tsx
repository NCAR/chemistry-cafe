import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  ExportChoice,
  ExportMechanismDialog,
  toFileBaseName,
} from "../src/components/ExportMechanismDialog";
import { Family, Mechanism } from "../src/types/chemistryModels";
import {
  MECHANISM_MESSAGE,
  MUSICBOX_URL,
  READY_MESSAGE,
} from "../src/helpers/musicBoxInteractive";

const mechanism: Mechanism = {
  id: "mechanism-id",
  name: "Test Mechanism",
  description: null,
  familyId: "family-id",
  speciesIds: ["species-a", "species-b"],
  reactionIds: ["reaction-id"],
  phaseIds: ["phase-gas"],
};

/** A family with one A -> B reaction. B is in the gas phase only if `valid`. */
const makeFamily = (valid: boolean): Family => ({
  id: "family-id",
  name: "Test Family",
  description: "",
  owner: null,
  isPublic: false,
  mechanisms: [mechanism],
  species: [
    { id: "species-a", name: "A", description: null, attributes: {} },
    { id: "species-b", name: "B", description: null, attributes: {} },
  ],
  phases: [
    {
      id: "phase-gas",
      name: "gas",
      description: null,
      speciesIds: valid ? ["species-a", "species-b"] : ["species-a"],
    },
  ],
  reactions: [
    {
      id: "reaction-id",
      name: "",
      description: null,
      type: "ARRHENIUS",
      gasPhaseId: "phase-gas",
      attributes: {},
      reactants: [{ speciesId: "species-a", coefficient: 1 }],
      products: [{ speciesId: "species-b", coefficient: 1 }],
    },
  ],
});

const currentChoice = (valid: boolean): ExportChoice => ({
  id: "current",
  label: "Test Mechanism",
  fileName: "Test_Mechanism",
  load: () => ({ mechanism, family: makeFamily(valid) }),
});

const verifiedChoice = (load: ExportChoice["load"]): ExportChoice => ({
  id: "verified",
  label: "v1 (verified)",
  fileName: "v1",
  validate: false,
  load,
});

const readText = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });

const renderDialog = (
  choices: ExportChoice[],
  props: { initialChoiceId?: string; initialFormatId?: string } = {},
) => {
  const onClose = vi.fn();
  render(
    <ExportMechanismDialog
      open
      onClose={onClose}
      choices={choices}
      {...props}
    />,
  );
  return onClose;
};

/** Waits until the mechanism loads and the download button is enabled. */
const findDownload = async () => {
  const button = screen.getByTestId("export-download");
  await waitFor(() => expect(button).toBeEnabled());
  return button;
};

describe("ExportMechanismDialog downloads", () => {
  let downloads: Array<{ name: string; blob: Blob }>;
  const originalCreate = window.URL.createObjectURL;
  const originalRevoke = window.URL.revokeObjectURL;

  beforeEach(() => {
    downloads = [];
    let lastBlob: Blob;
    window.URL.createObjectURL = vi.fn((blob: Blob) => {
      lastBlob = blob;
      return "blob:test";
    });
    window.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push({ name: this.download, blob: lastBlob });
    });
  });

  afterEach(() => {
    window.URL.createObjectURL = originalCreate;
    window.URL.revokeObjectURL = originalRevoke;
    vi.restoreAllMocks();
    cleanup();
  });

  it("downloads a valid mechanism in the selected format and closes", async () => {
    const onClose = renderDialog([currentChoice(true)]);
    fireEvent.click(screen.getByTestId("export-file-type-yaml"));
    fireEvent.click(await findDownload());

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toBe("Test_Mechanism.yml");
    expect(await readText(downloads[0].blob)).toContain("name: Test Mechanism");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the problems of an invalid mechanism and can download anyway", async () => {
    renderDialog([currentChoice(false)]);
    fireEvent.click(await findDownload());

    expect(
      await screen.findByTestId("validation-errors-modal"),
    ).toHaveTextContent("before you download it");
    expect(downloads).toHaveLength(0);

    fireEvent.click(screen.getByText("Download current, unverified state"));
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toBe("Test_Mechanism.json");
  });

  it("downloads a verified version with its metadata and without a check", async () => {
    const load = vi.fn(async () => ({
      mechanism,
      family: makeFamily(false),
      metadata: { versionName: "v1" },
    }));
    renderDialog([currentChoice(true), verifiedChoice(load)], {
      initialChoiceId: "verified",
    });
    fireEvent.click(await findDownload());

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(load).toHaveBeenCalledTimes(1);
    expect(downloads[0].name).toBe("v1.json");
    expect(JSON.parse(await readText(downloads[0].blob)).verification).toEqual({
      versionName: "v1",
    });
    expect(screen.queryByTestId("validation-errors-modal")).toBeNull();
  });

  it("loads a choice only when the user selects it", async () => {
    const load = vi.fn(async () => ({ mechanism, family: makeFamily(true) }));
    renderDialog([currentChoice(true), verifiedChoice(load)]);
    await findDownload();
    expect(load).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Mechanism" }));
    fireEvent.click(screen.getByRole("option", { name: "v1 (verified)" }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  });

  it("shows an error when the mechanism cannot load", async () => {
    renderDialog([
      verifiedChoice(async () => {
        throw new Error("Not found");
      }),
    ]);

    expect(
      await screen.findByText("The mechanism could not load: Not found"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("export-download")).toBeDisabled();
  });

  it("downloads a MusicBox configuration", async () => {
    renderDialog([currentChoice(true)], { initialFormatId: "musicbox" });
    const download = await findDownload();
    fireEvent.click(download);

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toBe("Test_Mechanism.musicbox.json");
  });
});

describe("ExportMechanismDialog: problems of the format", () => {
  let downloads: string[];

  beforeEach(() => {
    downloads = [];
    window.URL.createObjectURL = vi.fn(() => "blob:test");
    window.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  /** A family that KPP cannot write: KPP does not accept the name "1B". */
  const familyWithBadName = (): Family => {
    const family = makeFamily(true);
    return {
      ...family,
      species: family.species.map((s) =>
        s.id === "species-b" ? { ...s, name: "1B" } : s,
      ),
    };
  };

  it("downloads at once when the format has no problems", async () => {
    renderDialog([currentChoice(true)], { initialFormatId: "kpp" });
    fireEvent.click(await findDownload());

    await waitFor(() => expect(downloads).toEqual(["Test_Mechanism.zip"]));
    expect(screen.queryByTestId("export-problems-dialog")).toBeNull();
  });

  it("shows the problems and downloads only when the user accepts them", async () => {
    renderDialog(
      [
        {
          ...currentChoice(true),
          load: () => ({ mechanism, family: familyWithBadName() }),
        },
      ],
      { initialFormatId: "kpp" },
    );
    fireEvent.click(await findDownload());

    const problems = await screen.findByTestId("export-problems-dialog");
    expect(problems).toHaveTextContent("1B");
    expect(problems).toHaveTextContent("KPP needs a species name");
    expect(downloads).toHaveLength(0);

    fireEvent.click(within(problems).getByText("Cancel"));
    await waitFor(() =>
      expect(screen.queryByTestId("export-problems-dialog")).toBeNull(),
    );
    expect(downloads).toHaveLength(0);

    fireEvent.click(await findDownload());
    fireEvent.click(
      await screen.findByTestId("export-problems-download-anyway"),
    );
    await waitFor(() => expect(downloads).toEqual(["Test_Mechanism.zip"]));
  });
});

describe("ExportMechanismDialog: LaTeX", () => {
  afterEach(cleanup);

  it("opens the preview without a check", async () => {
    renderDialog([currentChoice(false)], { initialFormatId: "latex" });
    const button = await findDownload();
    expect(button).toHaveTextContent("Preview…");
    expect(screen.queryByText("Checks the mechanism first.")).toBeNull();
    fireEvent.click(button);

    expect(await screen.findByTestId("latex-preview")).toBeTruthy();
    expect(screen.queryByTestId("validation-errors-modal")).toBeNull();
  });
});

describe("ExportMechanismDialog: Open in MusicBox Interactive", () => {
  let target: { postMessage: ReturnType<typeof vi.fn>; close: () => void };
  let open: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    target = { postMessage: vi.fn(), close: vi.fn() };
    open = vi
      .spyOn(window, "open")
      .mockReturnValue(target as unknown as Window);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  const clickOpen = async (family: Family) => {
    renderDialog([
      { ...currentChoice(true), load: () => ({ mechanism, family }) },
    ]);
    const button = screen.getByTestId("export-open-in-musicbox");
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
  };

  /** Sends the "ready" message of MusicBox Interactive from the tab. */
  const sendReady = () => {
    // jsdom checks the type of MessageEvent.source, so the test sends a plain
    // Event with the same fields.
    const event = new Event("message");
    Object.assign(event, {
      source: target,
      origin: new URL(MUSICBOX_URL).origin,
      data: { type: READY_MESSAGE },
    });
    window.dispatchEvent(event);
  };

  it("sends a valid mechanism as a v1 JSON file", async () => {
    await clickOpen(makeFamily(true));
    // The tab opens at once, in the click, so the browser does not block it.
    expect(open).toHaveBeenCalledTimes(1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    sendReady();

    await waitFor(() => expect(target.postMessage).toHaveBeenCalled());
    const [message] = target.postMessage.mock.calls[0];
    expect(message.type).toBe(MECHANISM_MESSAGE);
    expect(message.file.name).toBe("mechanism.json");
    expect(JSON.parse(await readText(message.file)).name).toBe(mechanism.name);
  });

  it("closes the tab and shows the problems of an invalid mechanism", async () => {
    await clickOpen(makeFamily(false));

    expect(
      await screen.findByTestId("validation-errors-modal"),
    ).toHaveTextContent("before you open it in MusicBox Interactive");
    expect(target.close).toHaveBeenCalled();

    fireEvent.click(screen.getByText("Open current, unverified state"));
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("tells the user when the browser blocks the tab", async () => {
    open.mockReturnValue(null);
    await clickOpen(makeFamily(true));

    expect(screen.getByText(/The browser blocked the new tab/)).toBeTruthy();
  });
});

describe("toFileBaseName", () => {
  it("replaces the characters that a file name cannot have", () => {
    expect(toFileBaseName("Mozart Full / v3")).toBe("Mozart_Full_v3");
    expect(toFileBaseName("  ")).toBe("mechanism");
  });
});
