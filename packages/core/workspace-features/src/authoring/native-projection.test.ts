import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";

import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { parseFqn } from "@agentxm/extension-model/unstable/extensions";
import { withLiveWorkspaceObservations } from "@agentxm/workspace-kernel/workspace-state";
import { preflightAuthoredNativeProjection } from "./native-projection.js";
import { makeAuthoringWorkspace } from "./test-support/authoring-workspace.js";
import { recordingAuthoringWorkspaceLayer } from "./test-support/recording-authoring-workspace.js";
import { writeMinimalPackage } from "../testing/local-packages.js";

describe("authored native preflight documents", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("sees configured agents edited between two preflight runs", () => {
    const workspace = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
    cleanups.push(workspace.cleanup);
    workspace.writeSettings({ owner: "@acme", agents: ["claude-code"], instructionFiles: {} });
    fs.writeFileSync(nodePath.join(workspace.root, "axm.lock"), "version = 1\n");
    const stagingRoot = fs.realpathSync(
      fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-preflight-documents-")),
    );
    cleanups.push(() => fs.rmSync(stagingRoot, { recursive: true, force: true }));
    const packageRoot = writeMinimalPackage(nodePath.join(stagingRoot, "review"), "subagent", {
      name: "review",
      owner: "@acme",
    });
    return Effect.gen(function* () {
      const identity = yield* Effect.fromResult(parseFqn("@acme/subagents/review"));
      const preflight = preflightAuthoredNativeProjection({
        identity,
        packageRoot,
        enabled: true,
      }).pipe(withLiveWorkspaceObservations);
      const before = yield* preflight;
      workspace.writeSettings({ owner: "@acme", agents: ["codex"], instructionFiles: {} });
      const after = yield* preflight;
      expect((before.agentOutcomes ?? []).map((outcome) => outcome.agentId)).toEqual([
        "claude-code",
      ]);
      expect((after.agentOutcomes ?? []).map((outcome) => outcome.agentId)).toEqual(["codex"]);
    }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(workspace)));
  });
});
