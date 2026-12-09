import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MECHANISM_MESSAGE,
  MUSICBOX_URL,
  openMusicBoxWindow,
  READY_MESSAGE,
  READY_TIMEOUT_MS,
  sendFileToMusicBox,
} from "../src/helpers/musicBoxInteractive";

const ORIGIN = new URL(MUSICBOX_URL).origin;

// jsdom checks the type of MessageEvent.source, so the test sends a plain
// Event with the same fields.
const sendMessage = (fields: Record<string, unknown>) => {
  const event = new Event("message");
  Object.assign(event, fields);
  window.dispatchEvent(event);
};

/** Lets the promise of the file settle. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("openMusicBoxWindow", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens MusicBox Interactive with the import parameter in a new tab", () => {
    const target = {} as Window;
    const open = vi.spyOn(window, "open").mockReturnValue(target);

    expect(openMusicBoxWindow()).toBe(target);
    const [url, name, features] = open.mock.calls[0];
    expect(new URL(String(url)).origin).toBe(ORIGIN);
    expect(new URL(String(url)).searchParams.get("import")).toBe(
      "chemistry-cafe",
    );
    expect(name).toBe("_blank");
    // MBI needs window.opener, so the tab must not open with "noopener".
    expect(features).toBeUndefined();
  });

  it("gives null when the browser blocks the tab", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    expect(openMusicBoxWindow()).toBeNull();
  });
});

describe("sendFileToMusicBox", () => {
  let target: { postMessage: ReturnType<typeof vi.fn> };
  const file = new File(["{}"], "mechanism.json");

  beforeEach(() => {
    target = { postMessage: vi.fn() };
  });

  afterEach(() => vi.useRealTimers());

  it("sends the file when MusicBox Interactive is ready", async () => {
    sendFileToMusicBox(target as unknown as Window, () => file);
    sendMessage({
      source: target,
      origin: ORIGIN,
      data: { type: READY_MESSAGE },
    });
    await flush();

    expect(target.postMessage).toHaveBeenCalledWith(
      { type: MECHANISM_MESSAGE, file },
      ORIGIN,
    );
  });

  it("sends the file only once", async () => {
    sendFileToMusicBox(target as unknown as Window, () => file);
    const ready = {
      source: target,
      origin: ORIGIN,
      data: { type: READY_MESSAGE },
    };
    sendMessage(ready);
    sendMessage(ready);
    await flush();

    expect(target.postMessage).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["another origin", { origin: "https://evil.example" }],
    ["another window", { source: {} }],
    ["another message type", { data: { type: "other" } }],
  ])("ignores a message from %s", async (_name, change) => {
    sendFileToMusicBox(target as unknown as Window, () => file);
    sendMessage({
      source: target,
      origin: ORIGIN,
      data: { type: READY_MESSAGE },
      ...change,
    });
    await flush();

    expect(target.postMessage).not.toHaveBeenCalled();
  });

  it("stops waiting after the timeout", () => {
    vi.useFakeTimers();
    sendFileToMusicBox(target as unknown as Window, () => file);
    vi.advanceTimersByTime(READY_TIMEOUT_MS);
    sendMessage({
      source: target,
      origin: ORIGIN,
      data: { type: READY_MESSAGE },
    });

    expect(target.postMessage).not.toHaveBeenCalled();
  });
});
