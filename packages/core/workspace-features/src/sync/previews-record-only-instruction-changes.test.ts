import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { applySync, makeSyncFixture } from "../testing/sync-fixture.js";

/**
 * A stale instruction copy edited by hand is retained when its agent leaves;
 * sync withdraws only its recorded projection row.
 */
describe("record-only instruction changes", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("retains an edited stale copy and withdraws only its row", () => {
    const instructionFiles = { fileName: "AGENTS.md", gitignoreAliases: false };
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], instructionFiles },
      files: { "AGENTS.md": "# Workspace\n", "CLAUDE.md": "# Workspace\n" },
    });
    cleanups.push(workspace.cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          expect(workspace.readFile("axm.lock")).toContain("CLAUDE.md");
          workspace.writeSettings({ owner: "@acme", agents: ["codex"], instructionFiles });
          workspace.writeFile("CLAUDE.md", "# Edited by hand\n");

          yield* applySync();
          expect(workspace.readFile("CLAUDE.md")).toBe("# Edited by hand\n");
          expect(workspace.readFile("axm.lock")).not.toContain("CLAUDE.md");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
