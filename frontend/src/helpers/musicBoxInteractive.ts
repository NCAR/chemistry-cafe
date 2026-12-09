/**
 * Sends a mechanism to MusicBox Interactive (MBI) in a new browser tab.
 *
 * The two apps have different origins, so they use `window.postMessage`:
 * 1. Chemistry Cafe opens MBI with `?import=chemistry-cafe`.
 * 2. MBI loads, then sends a "ready" message to `window.opener`.
 * 3. Chemistry Cafe sends the mechanism file to the MBI origin.
 *
 * MBI accepts the file only from the origins in its allow list.
 */

export const MUSICBOX_URL: string =
  import.meta.env.VITE_MUSICBOX_URL || "https://musicbox.acom.ucar.edu";

export const READY_MESSAGE = "chemistry-cafe:ready";
export const MECHANISM_MESSAGE = "chemistry-cafe:mechanism";

/** The time that Chemistry Cafe waits for MBI to send "ready". */
export const READY_TIMEOUT_MS = 60_000;

/**
 * Opens the MBI tab. Call this directly in a click handler, before any
 * `await`, or the browser can block the popup. Gives null when the browser
 * blocks it.
 */
export const openMusicBoxWindow = (): Window | null => {
  const url = new URL(MUSICBOX_URL);
  url.searchParams.set("import", "chemistry-cafe");
  // Do not use "noopener". MBI needs `window.opener` to send "ready".
  return window.open(url.toString(), "_blank");
};

/**
 * Sends the file to the MBI tab after MBI sends "ready". The function does
 * not wait for MBI. It returns at once, and it stops listening after
 * READY_TIMEOUT_MS.
 */
export const sendFileToMusicBox = (
  target: Window,
  createFile: () => File | Promise<File>,
): void => {
  const origin = new URL(MUSICBOX_URL).origin;
  const filePromise = Promise.resolve().then(createFile);

  const cleanup = () => {
    window.removeEventListener("message", onMessage);
    window.clearTimeout(timeout);
  };

  const onMessage = async (event: MessageEvent) => {
    if (event.source !== target || event.origin !== origin) return;
    if (event.data?.type !== READY_MESSAGE) return;
    cleanup();
    target.postMessage(
      { type: MECHANISM_MESSAGE, file: await filePromise },
      origin,
    );
  };

  const timeout = window.setTimeout(cleanup, READY_TIMEOUT_MS);
  window.addEventListener("message", onMessage);
};
