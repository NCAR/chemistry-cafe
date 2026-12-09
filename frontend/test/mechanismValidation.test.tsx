import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { DownloadMechanismButton } from "../src/components/DownloadMechanismButton";
import { GeneralInfoView } from "../src/components/familyEditor/GeneralInfoView";
import { Family, Mechanism } from "../src/types/chemistryModels";
import {
  MECHANISM_MESSAGE,
  MUSICBOX_URL,
  READY_MESSAGE,
} from "../src/helpers/musicBoxInteractive";

vi.mock("../src/components/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "owner-id", username: "Owner", role: "admin" },
    setUser: vi.fn(),
  }),
}));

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
  owner: { id: "owner-id", username: "Owner", role: "admin" },
  isInDatabase: true,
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

const productMessage =
  "Species 'B' used in 'ARRHENIUS' is not defined in the 'gas' phase.";

describe("Validation before a download", () => {
  let anchorClick: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    anchorClick.mockRestore();
    cleanup();
  });

  it("blocks the download of an invalid mechanism", async () => {
    render(
      <DownloadMechanismButton
        mechanism={mechanism}
        family={makeFamily(false)}
      />,
    );
    fireEvent.click(screen.getByTestId("download-mechanism"));
    fireEvent.click(screen.getByTestId("download-v1-json"));

    expect(
      await screen.findByTestId("validation-errors-modal"),
    ).toHaveTextContent(productMessage);
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it("downloads a valid mechanism", async () => {
    render(
      <DownloadMechanismButton
        mechanism={mechanism}
        family={makeFamily(true)}
      />,
    );
    fireEvent.click(screen.getByTestId("download-mechanism"));
    fireEvent.click(screen.getByTestId("download-v1-json"));

    await waitFor(() => expect(anchorClick).toHaveBeenCalled());
    expect(screen.queryByTestId("validation-errors-modal")).toBeNull();
  });
});

describe("Open in MusicBox Interactive", () => {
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

  const clickOpen = (family: Family) => {
    render(<DownloadMechanismButton mechanism={mechanism} family={family} />);
    fireEvent.click(screen.getByTestId("download-mechanism"));
    fireEvent.click(screen.getByTestId("open-in-musicbox"));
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
    clickOpen(makeFamily(true));
    // The tab opens at once, in the click, so the browser does not block it.
    expect(open).toHaveBeenCalledTimes(1);
    // The handler stops waiting for "ready" only after the validation.
    await new Promise((resolve) => setTimeout(resolve, 0));
    sendReady();

    await waitFor(() => expect(target.postMessage).toHaveBeenCalled());
    const [message] = target.postMessage.mock.calls[0];
    expect(message.type).toBe(MECHANISM_MESSAGE);
    expect(message.file.name).toBe("mechanism.json");
    // jsdom's File has no text(), so the test reads it with a FileReader.
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(message.file);
    });
    expect(JSON.parse(text).name).toBe(mechanism.name);
  });

  it("closes the tab and shows the problems of an invalid mechanism", async () => {
    clickOpen(makeFamily(false));

    expect(
      await screen.findByTestId("validation-errors-modal"),
    ).toHaveTextContent("before you open it in MusicBox Interactive");
    expect(target.close).toHaveBeenCalled();

    fireEvent.click(screen.getByText("Open current, unverified state"));
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("tells the user when the browser blocks the tab", () => {
    open.mockReturnValue(null);
    clickOpen(makeFamily(true));

    expect(screen.getByText(/The browser blocked the new tab/)).toBeTruthy();
  });
});

describe("Validation before a family becomes public", () => {
  afterEach(cleanup);

  const renderView = (family: Family) => {
    const onChangeVisibility = vi.fn();
    render(
      <GeneralInfoView
        family={family}
        updateFamily={vi.fn()}
        onDelete={vi.fn()}
        onPublish={vi.fn()}
        onChangeVisibility={onChangeVisibility}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox"));
    return onChangeVisibility;
  };

  it("blocks the change to public when a mechanism is invalid", async () => {
    const onChangeVisibility = renderView(makeFamily(false));

    const modal = await screen.findByTestId("validation-errors-modal");
    expect(modal).toHaveTextContent(`${productMessage} (Test Mechanism)`);
    expect(modal).toHaveTextContent("Reactions: 1 with problems");
    expect(screen.queryByTestId("confirm-action")).toBeNull();
    expect(onChangeVisibility).not.toHaveBeenCalled();
  });

  it("asks for confirmation when all mechanisms are valid", async () => {
    const onChangeVisibility = renderView(makeFamily(true));

    fireEvent.click(await screen.findByTestId("confirm-action"));
    expect(onChangeVisibility).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId("validation-errors-modal")).toBeNull();
  });
});
