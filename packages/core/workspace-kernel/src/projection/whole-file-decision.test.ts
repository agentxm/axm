import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { ProjectionDigestSchema, type RecordedManagedOutputRow } from "../workspace-state/index.js";
import { decideOutputDeletion } from "./deletion-guard.js";
import { decideWholeFileWrite } from "./whole-file-decision.js";

const gen = ProjectionDigestSchema.make(`sha256:${"a".repeat(64)}`);
const rendered = "rendered\n";

describe("decideWholeFileWrite", () => {
  it.effect("rewrites a contract-stale row even when its generation matches", () =>
    Effect.gen(function* () {
      expect(
        yield* decideWholeFileWrite({
          recorded: Option.some<RecordedManagedOutputRow>({
            row: {
              gen,
              output: ProjectionDigestSchema.make(
                "sha256:08b2ab97e4813ac766d37e3322d58e632c9bbb6e11c8e78f5cd94847a48d6158",
              ),
            },
            stale: true,
          }),
          gen,
          bytes: Option.some("last written\n"),
          rendered,
          replaceUnrecorded: false,
        }),
      ).toEqual({ _tag: "write", lastWrite: "matches" });
    }),
  );
});

describe("decideOutputDeletion", () => {
  it.effect("retains an unrecorded file even when discarding modified output", () =>
    Effect.gen(function* () {
      expect(
        yield* decideOutputDeletion({
          recorded: Option.none(),
          bytes: Option.some(rendered),
          expectedRender: Option.some(rendered),
          discardModified: true,
        }),
      ).toEqual({ _tag: "retain", reason: "unrecorded" });
    }),
  );
});
