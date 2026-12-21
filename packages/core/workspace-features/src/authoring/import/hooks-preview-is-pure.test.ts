import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
  previewExecution,
} from "../test-support/authoring-workspace.js";
import { ImportNativeExtension } from "./import-native-extension.js";

describe("Native Hook import preview", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });
  it.effect("describes import without mutating or executing native content", () =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(created.cleanup);
      created.write("native/hook.sh", "#!/bin/bash\ntouch executed-sentinel\n");
      created.write(
        "native/hooks.json",
        JSON.stringify({
          hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "bash hook.sh" }] }] },
        }),
      );
      const before = created.snapshot();
      const result = yield* Effect.gen(function* () {
        const candidate = yield* ImportNativeExtension.prepare({
          type: "hook",
          source: nodePath.join(created.root, "native"),
          target: "@acme/hooks/audit",
          protocol: "claude-code",
          enable: false,
        });
        return yield* ImportNativeExtension.previewOrApply(candidate, previewExecution);
      }).pipe(Effect.scoped, Effect.provide(authoringWorkspaceLayer(created)));
      expect(deriveOperationOutcome(result)).toBe("previewed");
      expect(created.snapshot()).toEqual(before);
    }),
  );
});
