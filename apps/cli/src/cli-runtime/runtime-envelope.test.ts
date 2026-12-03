import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { ScreenLoggerLive } from "../screen/index.js";
import { verboseFlag, debugFlag, quietFlag, jsonFlag } from "../cli-flags/index.js";
import { nonInteractiveFlag } from "../cli-flags/index.js";
import { ExitCode, makeAppError } from "../app-error/index.js";
import { processOutcome } from "./process-outcome.js";
import { TelemetryClientTest } from "../telemetry/index.js";
import { makeFoundationLayer, withCliErrorHandling } from "./runtime-envelope.js";

/**
 * Provide the global flag settings that the foundation layer expects.
 * The Effect CLI framework normally provides these at command dispatch.
 */
const globalFlagLayer = Layer.mergeAll(
  Layer.succeed(nonInteractiveFlag, Option.some(true)),
  Layer.succeed(verboseFlag, false),
  Layer.succeed(debugFlag, false),
  Layer.succeed(quietFlag, false),
);

const testLayer = (format: Parameters<typeof makeFoundationLayer>[0]) =>
  Layer.provide(makeFoundationLayer(format), globalFlagLayer);

describe("withCliErrorHandling", () => {
  let stdoutWrites: Array<string>;
  let stderrWrites: Array<string>;
  let stdoutWriteSpy: MockInstance;
  let stderrWriteSpy: MockInstance;

  beforeEach(() => {
    stdoutWrites = [];
    stderrWrites = [];
    stdoutWriteSpy = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((...args: Array<unknown>) => {
        stdoutWrites.push(String(args[0]));
        const callback = args.find(
          (arg): arg is (error?: Error | null) => void => typeof arg === "function",
        );
        callback?.();
        return true;
      });
    stderrWriteSpy = vi
      .spyOn(process.stderr, "write")
      .mockImplementation((...args: Array<unknown>) => {
        stderrWrites.push(String(args[0]));
        const callback = args.find(
          (arg): arg is (error?: Error | null) => void => typeof arg === "function",
        );
        callback?.();
        return true;
      });
  });

  afterEach(() => {
    stdoutWriteSpy.mockRestore();
    stderrWriteSpy.mockRestore();
  });

  it.effect("json mode: a defect exits internal with the stable error envelope on stdout", () =>
    Effect.gen(function* () {
      const exit = yield* withCliErrorHandling(Effect.die(new Error("boom")), {
        command: "test",
        format: "json",
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            globalFlagLayer,
            testLayer("json"),
            Layer.succeed(jsonFlag, Option.some(true)),
            TelemetryClientTest,
            NodeServices.layer,
          ),
        ),
        Effect.exit,
      );

      expect(exit).toEqual(Exit.succeed(processOutcome(ExitCode.Internal)));
      expect(stdoutWrites).toHaveLength(1);
      expect(JSON.parse(stdoutWrites[0] ?? "")).toMatchObject({
        ok: false,
        code: "internal",
        detail: "boom",
      });
    }),
  );

  it.effect("fails error delivery without recursively writing to a broken channel", () =>
    Effect.gen(function* () {
      const broken =
        (writes: Array<string>) =>
        (...args: Array<unknown>) => {
          writes.push(String(args[0]));
          const callback = args.find(
            (arg): arg is (error?: Error | null) => void => typeof arg === "function",
          );
          callback?.(Object.assign(new Error("sensitive stream detail"), { code: "EPIPE" }));
          return true;
        };
      stderrWriteSpy.mockImplementation(broken(stderrWrites));
      stdoutWriteSpy.mockImplementation(broken(stdoutWrites));
      const exit = yield* withCliErrorHandling(
        Effect.fail(makeAppError({ code: "conflict", detail: "Cannot apply this change" })),
        { command: "test", format: "text" },
      ).pipe(Effect.exit);
      expect(exit).toEqual(Exit.succeed(processOutcome(ExitCode.Conflict)));
      expect(stdoutWrites.length + stderrWrites.length).toBe(1);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          globalFlagLayer,
          Layer.provideMerge(ScreenLoggerLive("normal"), testLayer("text")),
          Layer.succeed(jsonFlag, Option.none()),
          TelemetryClientTest,
          NodeServices.layer,
        ),
      ),
    ),
  );
});
