import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { afterEach, beforeEach } from "vitest";

import type { NativeLocationOutcome } from "../locations/index.js";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import {
  ConfiguredAgentOutcomesProviderTest,
  WorkspaceStateTest,
} from "../workspace-state/testing.js";
import {
  captureNativeOutputRetention,
  validateNativeOutputPostconditions,
} from "./native-output-postconditions.js";

/**
 * The closure postcondition over a real temporary workspace and the
 * production read views. The case calls the validator directly, as a
 * closure's `validate` does after its last write.
 */
let root: string;

beforeEach(() => {
  root = nodeFs.realpathSync(nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-postcond-")));
});

afterEach(() => {
  nodeFs.rmSync(root, { recursive: true, force: true });
});

const retainedFile = (path: string): NativeLocationOutcome => ({
  scope: "project",
  address: { kind: "file", path },
  aliases: [path],
  configuredConsumers: ["claude-code"],
  potentialReaders: [],
  policyReasons: [],
  ownership: "owned",
  state: "retained",
  availability: [],
});

const grounded = <A, E, R>(
  effect: Effect.Effect<
    A,
    E,
    R | Effect.Services<ReturnType<typeof validateNativeOutputPostconditions>>
  >,
) =>
  effect.pipe(
    Effect.provide(
      Layer.mergeAll(
        WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }),
        ConfiguredAgentOutcomesProviderTest,
      ).pipe(
        Layer.provideMerge(Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest)),
      ),
    ),
  );

describe("native output postconditions", () => {
  it.effect("refuses when a retained native unit changed before the final readback", () =>
    Effect.gen(function* () {
      const file = nodePath.join(root, ".claude", "agents", "reviewer.md");
      nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
      nodeFs.writeFileSync(file, "Retained reviewer.\n");
      const retained = yield* captureNativeOutputRetention([retainedFile(file)]);
      yield* validateNativeOutputPostconditions([], [], retained);

      nodeFs.writeFileSync(file, "Changed by another writer.\n");
      const failure = yield* Effect.flip(validateNativeOutputPostconditions([], [], retained));
      expect(failure).toMatchObject({
        _tag: "OperationRefused",
        category: "conflict",
        detail: "Cannot verify final native output postconditions",
        cause: { _tag: "ProjectionIoFailed", path: file, cause: "retained-native-unit-changed" },
      });
    }).pipe(grounded),
  );
});
