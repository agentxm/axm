import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { renderSuggestedAction } from "@agentxm/workspace-kernel/operations";

import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import {
  expectProtectedStateUntouched,
  snapshotProtectedState,
} from "../../test-support/preview-purity.js";
import { getAppError } from "../../test-support/test-helpers.js";
import { handleSync } from "./handler.js";

describe("Sync checks require preview", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect("refuses a check without preview before repairing a divergent projection", () =>
    Effect.gen(function* () {
      const workspace = makeSpecWorkspace({
        machine: true,
        flags: { json: true },
        recordWrites: true,
        settings: { agents: ["claude-code"] },
      });
      cleanups.push(workspace.cleanup);
      // A workspace that genuinely needs reconciliation: an obsolete managed
      // entry an apply would repair. The refusal must precede that repair.
      workspace.files.writeFile(
        `${workspace.root}/.mcp.json`,
        `${JSON.stringify(
          {
            mcpServers: {
              obsolete: {
                command: "node",
                args: ["obsolete-server.js"],
              },
            },
          },
          null,
          2,
        )}\n`,
      );
      const before = snapshotProtectedState(workspace.root);
      workspace.writes.splice(0);

      const failure = yield* handleSync({ preview: false, failOnChange: true }).pipe(
        Effect.provide(workspace.layer),
        Effect.flip,
      );

      const error = getAppError(failure);
      expect(error.code).toBe("usage");
      expect(error.detail).toBe("--fail-on-change requires --preview");
      expect(error.suggestions?.map(renderSuggestedAction)).toEqual([
        {
          description: "Check whether the workspace is in sync",
          cmd: "axm sync --preview --fail-on-change",
        },
      ]);
      expectProtectedStateUntouched({
        root: workspace.root,
        before,
        writes: workspace.writes,
      });
    }),
  );
});
