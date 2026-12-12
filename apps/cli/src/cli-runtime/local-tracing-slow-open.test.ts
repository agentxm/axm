import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  LocalTraceReceiptOpen,
  type LocalTraceReceiptHandle,
} from "./local-trace-receipt-writer/index.js";
import { localTracingCollector } from "../test-support/local-tracing-collector.js";
import { withLocalTracing } from "./local-tracing.js";

const delayedOpen = Effect.gen(function* () {
  const directory = yield* Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "axm-late-trace-"))),
    (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
  );
  const gate = Promise.withResolvers<void>();
  const closed = Promise.withResolvers<void>();
  const openReceipt = async (path: string): Promise<LocalTraceReceiptHandle> => {
    const handle = await open(path, "wx", 0o600);
    await gate.promise;
    return {
      write: (bytes, offset, length, position) => handle.write(bytes, offset, length, position),
      truncate: (length) => handle.truncate(length),
      close: async () => {
        await handle.close();
        closed.resolve();
      },
    };
  };
  return {
    openReceipt,
    path: join(directory, "receipt.json"),
    release: gate.resolve,
    closed: closed.promise,
  };
});

it.live("finishes the same receipt when exclusive open outlasts the startup wait", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const receiver = yield* localTracingCollector();
      const { openReceipt, path, release } = yield* delayedOpen;
      const result = yield* withLocalTracing(
        Effect.sync(() => {
          release();
          return 42;
        }),
        { AXM_TRACE: "1", AXM_TRACE_ENDPOINT: receiver.endpoint, AXM_TRACE_RECEIPT: path },
      ).pipe(Effect.provideService(LocalTraceReceiptOpen, openReceipt));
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
      const { openReceipt, path, release, closed } = yield* delayedOpen;
      const result = yield* withLocalTracing(Effect.succeed(42), { AXM_TRACE_RECEIPT: path }).pipe(
        Effect.provideService(LocalTraceReceiptOpen, openReceipt),
      );
      release();
      yield* Effect.promise(() => closed);
      expect(result).toBe(42);
    }),
  ),
);
