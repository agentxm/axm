import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { vi } from "vitest";
import { localTracingCollector } from "../test-support/local-tracing-collector.js";
import { withLocalTracing } from "./local-tracing.js";

vi.mock(import("node:fs/promises"), async (original) => {
  const fs = await original();
  return { ...fs, open: vi.fn(fs.open) };
});

const delayedOpen = Effect.gen(function* () {
  const directory = yield* Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "axm-late-trace-"))),
    (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
  );
  const fs = yield* Effect.promise(() =>
    vi.importActual<typeof import("node:fs/promises")>("node:fs/promises"),
  );
  const gate = Promise.withResolvers<void>();
  const closed = Promise.withResolvers<void>();
  vi.mocked(open).mockImplementationOnce(async (...args) => {
    const handle = await fs.open(...args);
    const close = handle.close.bind(handle);
    vi.spyOn(handle, "close").mockImplementation(async () => {
      await close();
      closed.resolve();
    });
    await gate.promise;
    return handle;
  });
  return { path: join(directory, "receipt.json"), release: gate.resolve, closed: closed.promise };
});

it.live("finishes the same receipt when exclusive open outlasts the startup wait", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const receiver = yield* localTracingCollector();
      const { path, release } = yield* delayedOpen;
      const result = yield* withLocalTracing(
        Effect.sync(() => {
          release();
          return 42;
        }),
        { AXM_TRACE: "1", AXM_TRACE_ENDPOINT: receiver.endpoint, AXM_TRACE_RECEIPT: path },
      );
      expect(result).toBe(42);
      const text = yield* Effect.promise(() => readFile(path, "utf8"));
      expect(JSON.parse(text)).toMatchObject({
        producerComplete: true,
        traceId: expect.any(String),
      });
    }),
  ),
);

it.live("closes an exclusive handle delivered after the shutdown deadline", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const { path, release, closed } = yield* delayedOpen;
      const result = yield* withLocalTracing(Effect.succeed(42), { AXM_TRACE_RECEIPT: path });
      release();
      yield* Effect.promise(() => closed);
      expect(result).toBe(42);
    }),
  ),
);
