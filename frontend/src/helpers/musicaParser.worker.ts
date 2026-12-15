import { initModule, mechanismConfiguration } from "@ncar/musica";

// Runs the musica parser of a mechanism off the main thread. The parser takes
// most of the time of a check, so the page stays responsive. See
// musicaParser.ts.

export type ParserRequest = { id: number; json: string };

export type ParserError = {
  code?: string;
  message: string;
  path?: string | null;
};

export type ParserResponse =
  | { id: number; errors: ParserError[] }
  | { id: number; failure: string };

self.onmessage = async (event: MessageEvent<ParserRequest>) => {
  const { id, json } = event.data;
  let response: ParserResponse;
  try {
    await initModule();
    const errors: ParserError[] = mechanismConfiguration
      .parseMechanismFromString(json)
      .errors.map((e: ParserError) => ({
        code: e.code,
        message: e.message,
        path: e.path,
      }));
    response = { id, errors };
  } catch (e) {
    response = { id, failure: e instanceof Error ? e.message : String(e) };
  }
  self.postMessage(response);
};
