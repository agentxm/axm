import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";

import { afterEach, describe, expect, it } from "@effect/vitest";
import { vi } from "vitest";
import YAML from "yaml";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import { applyPlannedProjections } from "@agentxm/workspace-kernel/projection";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import { FileSystemRecorder } from "@agentxm/test-support";
import { parseFqn } from "@agentxm/extension-model/unstable/extensions";
import {
  withLiveWorkspaceObservations,
  workspaceQuery,
  WorkspaceLocation,
  resolveWorkspaceExtensionRef,
} from "@agentxm/workspace-kernel/workspace-state";
import { preflightAuthoredNativeProjection } from "./native-projection.js";
import { makeAuthoringWorkspace } from "./test-support/authoring-workspace.js";
import { recordingAuthoringWorkspaceLayer } from "./test-support/recording-authoring-workspace.js";
import { writeMinimalPackage } from "../testing/local-packages.js";

describe("authored native preflight documents", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "source resolution and native authoring preflight share one package body and see a later source change",
    () => {
      const workspace = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(workspace.cleanup);
      const packageRoot = writeMinimalPackage(
        nodePath.join(workspace.root, "subagents", "review"),
        "subagent",
        {
          name: "review",
          owner: "@acme",
          version: "1.0.0",
        },
        { "payload.txt": "first revision" },
      );
      const payload = nodePath.join(packageRoot, "payload.txt");
      const manifest = nodePath.join(packageRoot, "subagent.json");
      return Effect.gen(function* () {
        const recorder = yield* FileSystemRecorder;
        const location = yield* WorkspaceLocation;
        const layout = yield* Ref.get(location.layout);
        const identity = yield* Effect.fromResult(parseFqn("@acme/subagents/review"));
        const evaluate = workspaceQuery(
          Effect.all(
            [
              resolveWorkspaceExtensionRef({
                settingsName: "review",
                source: "workspace",
                expectedType: "subagent",
                layout,
                scope: "project",
              }),
              preflightAuthoredNativeProjection({ identity, packageRoot, enabled: true }),
            ],
            { concurrency: 2 },
          ),
        );
        const original = fs.readFileSync(manifest, "utf8");
        const parser = vi.spyOn(JSON, "parse");
        try {
          const [first, initialOutput] = yield* evaluate;
          expect(first.version).toBe("1.0.0");
          expect(initialOutput.agentOutputStatuses?.map((outcome) => outcome.agentId)).toEqual([
            "claude-code",
          ]);
          expect(recorder.contentReads(payload)).toBe(1);
          expect(recorder.contentReads(manifest)).toBe(1);
          fs.writeFileSync(payload, "changed revision");
          expect(parser.mock.calls.filter(([raw]) => raw === original)).toHaveLength(1);
          const changed = original.replace('"1.0.0"', '"2.0.0"');
          fs.writeFileSync(manifest, changed);
          const [second, currentOutput] = yield* evaluate;
          expect(second.sourceHash).not.toBe(first.sourceHash);
          expect(second.version).toBe("2.0.0");
          expect(currentOutput.agentOutputStatuses?.map((outcome) => outcome.agentId)).toEqual([
            "claude-code",
          ]);
          expect(recorder.contentReads(payload)).toBe(2);
          expect(recorder.contentReads(manifest)).toBe(2);
          expect(parser.mock.calls.filter(([raw]) => raw === changed)).toHaveLength(1);
        } finally {
          parser.mockRestore();
        }
      }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(workspace)));
    },
  );

  it.effect(
    "Rule source hashing and both projection consumers read the body once and parse its frontmatter once",
    () => {
      const workspace = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(workspace.cleanup);
      workspace.writeSettings({ owner: "@acme", agents: ["claude-code"], instructionFiles: false });
      workspace.write("axm.lock", "version = 1\n");
      const packageRoot = writeMinimalPackage(
        nodePath.join(workspace.root, "rules", "review"),
        "rule",
        { owner: "@acme", name: "review", version: "1.0.0" },
      );
      const file = nodePath.join(packageRoot, "src", "RULE.md");
      const body = (value: string) => "---\npurpose: " + value + "\n---\nUse this rule.\n";
      fs.writeFileSync(file, body("first"));
      return Effect.gen(function* () {
        const layout = yield* Ref.get((yield* WorkspaceLocation).layout);
        const recorder = yield* FileSystemRecorder;
        const identity = yield* Effect.fromResult(parseFqn("@acme/rules/review"));
        const preflight = preflightAuthoredNativeProjection({
          identity,
          packageRoot,
          enabled: true,
        });
        const inspect = workspaceQuery(
          Effect.all(
            [
              resolveWorkspaceExtensionRef({
                settingsName: "review",
                source: "workspace",
                expectedType: "rule",
                layout,
                scope: "project",
              }),
              preflight,
              preflight,
            ],
            { concurrency: 3 },
          ),
        );
        const parser = vi.spyOn(YAML, "parse");
        try {
          const [before, first, second] = yield* inspect;
          expect(first).toEqual(second);
          expect(before.type).toBe("rule");
          expect(recorder.contentReads(file)).toBe(1);
          expect(
            parser.mock.calls.filter(([text]) => text.includes("purpose: first")),
          ).toHaveLength(1);
          fs.writeFileSync(file, body("second"));
          const [after, left, right] = yield* inspect;
          expect(left).toEqual(right);
          expect(after.sourceHash).not.toBe(before.sourceHash);
          expect(recorder.contentReads(file)).toBe(2);
          expect(
            parser.mock.calls.filter(([text]) => text.includes("purpose: second")),
          ).toHaveLength(1);
        } finally {
          parser.mockRestore();
        }
      }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(workspace)));
    },
  );

  it.effect(
    "Rule output rendering reads alias health only on demand and shares the walk until the next operation",
    () => {
      const workspace = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(workspace.cleanup);
      workspace.writeSettings({
        owner: "@acme",
        agents: ["claude-code"],
        instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false },
      });
      workspace.write("axm.lock", "version = 1\n");
      workspace.write("AGENTS.md", "Portable guidance.\n");
      const alias = nodePath.join(workspace.root, "CLAUDE.md");
      fs.symlinkSync("AGENTS.md", alias);
      const nested = nodePath.join(workspace.root, "ordinary");
      fs.mkdirSync(nested);
      return Effect.gen(function* () {
        const manager = yield* RuleManager;
        const recorder = yield* FileSystemRecorder;
        const walks = () => recorder.calls({ path: nested, method: "readDirectoryEntries" }).length;
        yield* applyPlannedProjections(manager);
        expect(walks()).toBe(0);
        const rendered = workspaceQuery(
          Effect.all(
            [manager.aggregateProjectionObservation, manager.aggregateProjectionObservation],
            { concurrency: 2 },
          ),
        );
        const [first, second] = yield* rendered;
        expect(first).toEqual(second);
        expect(first.agents).toEqual(["claude-code"]);
        expect(first.targets).toEqual([{ path: "AGENTS.md", agentIds: ["claude-code"] }]);
        expect(walks()).toBe(1);
        fs.unlinkSync(alias);
        fs.writeFileSync(alias, "Different guidance.\n");
        const [changed, unchangedConsumer] = yield* rendered;
        expect(changed).toEqual(unchangedConsumer);
        expect(changed.agents).toEqual([]);
        expect(changed.targets).toEqual([{ path: "AGENTS.md" }]);
        expect(walks()).toBe(2);
      }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(workspace)));
    },
  );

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
      expect((before.agentOutputStatuses ?? []).map((outcome) => outcome.agentId)).toEqual([
        "claude-code",
      ]);
      expect((after.agentOutputStatuses ?? []).map((outcome) => outcome.agentId)).toEqual([
        "codex",
      ]);
    }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(workspace)));
  });
});
