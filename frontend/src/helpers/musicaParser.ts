import { initModule, mechanismConfiguration } from "@ncar/musica";
import type {
  ParserError,
  ParserRequest,
  ParserResponse,
} from "./musicaParser.worker";

// Parses a mechanism with musica in a Web Worker. The musica parser takes
// about 65 ms for a large mechanism, and a large family has many mechanisms.
// On the main thread, the checks block the page for seconds after the editor
// opens. Where the browser has no Worker (tests), or the worker does not
// load, the parser runs on the main thread.

export type { ParserError };

type Pending = {
  json: string;
  resolve: (errors: ParserError[]) => void;
  reject: (error: Error) => void;
};

/** Undefined: not made yet. Null: the parser runs on the main thread. */
let worker: Worker | null | undefined;
let nextId = 0;
const pending = new Map<number, Pending>();

const parseOnMainThread = async (json: string): Promise<ParserError[]> => {
  await initModule();
  return mechanismConfiguration.parseMechanismFromString(json).errors;
};

/** Stops the worker and parses the waiting requests on the main thread. */
const fallBackToMainThread = () => {
  worker?.terminate();
  worker = null;
  const waiting = [...pending.values()];
  pending.clear();
  for (const p of waiting) {
    parseOnMainThread(p.json).then(p.resolve, p.reject);
  }
};

const getWorker = (): Worker | null => {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined") {
    worker = null;
    return worker;
  }
  try {
    worker = new Worker(new URL("./musicaParser.worker.ts", import.meta.url), {
      type: "module",
    });
  } catch {
    worker = null;
    return worker;
  }
  worker.onmessage = (event: MessageEvent<ParserResponse>) => {
    const response = event.data;
    const p = pending.get(response.id);
    if (!p) return;
    pending.delete(response.id);
    if ("failure" in response) {
      p.reject(new Error(response.failure));
    } else {
      p.resolve(response.errors);
    }
  };
  // The worker script or the WASM module did not load.
  worker.onerror = (event) => {
    event.preventDefault();
    console.warn(
      "The musica worker did not load, so the checks run on the main thread.",
    );
    fallBackToMainThread();
  };
  return worker;
};

/**
 * Parses the JSON of a v1 mechanism with musica.
 * @returns The errors of the parser. The list is empty when the mechanism is valid.
 */
export const parseMechanism = (json: string): Promise<ParserError[]> => {
  const w = getWorker();
  if (!w) return parseOnMainThread(json);
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { json, resolve, reject });
    const request: ParserRequest = { id, json };
    w.postMessage(request);
  });
};

/** Forgets the worker. Only the tests use it. */
export const resetMusicaParser = () => {
  worker?.terminate();
  worker = undefined;
  pending.clear();
};
