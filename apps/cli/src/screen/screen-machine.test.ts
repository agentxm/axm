import { OperationExitLive, getOperationSettlement } from "../cli-runtime/operation-exit.js";
import * as Option from "effect/Option";
import { emitDocument } from "./index.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import { Output, outputState } from "./output.js";
import { makeTestOutputStreams } from "./streams.js";

describe("machine Output", () => {
  it.effect("rejects a second final result before writing it", () => {
    const streams = makeTestOutputStreams();
    return Effect.gen(function* () {
      const screen = yield* Output;
      const first = { mode: "apply", outcome: "no-op", exitCode: 0 } as const;
      yield* emitDocument(screen, "first", Schema.String, { completion: first });
      const second = yield* Effect.exit(
        emitDocument(screen, "second", Schema.String, {
          completion: { mode: "query", outcome: "completed", exitCode: 1 },
        }),
      );
      expect(yield* getOperationSettlement).toEqual(Option.some(first));

      expect(second._tag).toBe("Failure");
      expect(streams.state.stdout).toHaveLength(1);
      expect(JSON.parse(streams.state.stdout[0] ?? "")).toMatchObject({ result: "first" });
    }).pipe(
      Effect.provide(
        Layer.merge(
          OperationExitLive,
          Layer.provide(outputState({ machine: true, quiet: false }), streams.layer),
        ),
      ),
    );
  });
});
