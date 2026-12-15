import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMechanism, resetMusicaParser } from "../src/helpers/musicaParser";
import type {
  ParserRequest,
  ParserResponse,
} from "../src/helpers/musicaParser.worker";

/** A fake Worker. The test decides how it answers each request. */
class FakeWorker {
  static last: FakeWorker;
  requests: ParserRequest[] = [];
  terminated = false;
  onmessage: ((event: MessageEvent<ParserResponse>) => void) | null = null;
  onerror: ((event: { preventDefault: () => void }) => void) | null = null;
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(request: ParserRequest) {
    this.requests.push(request);
  }
  terminate() {
    this.terminated = true;
  }
  answer(response: ParserResponse) {
    this.onmessage?.({ data: response } as MessageEvent<ParserResponse>);
  }
}

const valid = JSON.stringify({
  version: "1.0.0",
  name: "Empty",
  species: [],
  phases: [],
  reactions: [],
});

describe("parseMechanism", () => {
  afterEach(() => {
    resetMusicaParser();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("parses on the main thread when the browser has no Worker", async () => {
    expect(await parseMechanism(valid)).toEqual([]);
    expect(
      (await parseMechanism("{}")).map((e) => e.message).join(" "),
    ).toMatch(/version/i);
  });

  it("sends each request to the worker and gives each answer to its request", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const first = parseMechanism("first");
    const second = parseMechanism("second");
    const worker = FakeWorker.last;
    expect(worker.requests.map((r) => r.json)).toEqual(["first", "second"]);

    worker.answer({
      id: worker.requests[1].id,
      errors: [{ message: "second error" }],
    });
    worker.answer({ id: worker.requests[0].id, errors: [] });

    expect(await first).toEqual([]);
    expect(await second).toEqual([{ message: "second error" }]);
  });

  it("rejects a request when the parser in the worker fails", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const result = parseMechanism("bad");
    const worker = FakeWorker.last;
    worker.answer({ id: worker.requests[0].id, failure: "out of memory" });
    await expect(result).rejects.toThrow("out of memory");
  });

  it("parses on the main thread when the worker does not load", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const waiting = parseMechanism(valid);
    const worker = FakeWorker.last;

    worker.onerror?.({ preventDefault: () => {} });

    expect(await waiting).toEqual([]);
    expect(worker.terminated).toBe(true);
    // Later requests do not use the worker.
    expect(await parseMechanism(valid)).toEqual([]);
    expect(worker.requests).toHaveLength(1);
  });
});
