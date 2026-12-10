import * as fs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import { FileSystemRecorder } from "@agentxm/test-support";
import { NativeReadableFileVersionsTest } from "@agentxm/workspace-kernel/locations/testing";
import * as Tracer from "effect/Tracer";
import { afterEach } from "vitest";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { applyExecution, makeAuthoringWorkspace } from "../test-support/authoring-workspace.js";
import { createRequestFor } from "../test-support/create-requests.js";
import { recordingAuthoringWorkspaceLayer } from "../test-support/recording-authoring-workspace.js";
import { CreateExtension, type CreatableExtensionType } from "./create-extension.js";

const SNAPSHOT_SPAN = "axm.publish.snapshot";

describe("authored-step preflight", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const workspaceFor = () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
    cleanups.push(created.cleanup);
    created.writeSettings({ owner: "@acme", agents: ["claude-code"], instructionFiles: {} });
    // An accepted-resolution document exists, so every reader decodes both documents.
    created.write("axm.lock", "version = 1\n");
    return created;
  };

  /**
   * Prepare and apply one creation. `onSnapshot` runs synchronously when the
   * first transaction snapshot starts, after the authored preflight finished.
   */
  const applyCreated = (type: CreatableExtensionType, onSnapshot?: () => void) =>
    Effect.gen(function* () {
      const prepared = yield* CreateExtension.prepare(createRequestFor(type, "review"));
      let snapshotStarted = false;
      const tracer = Tracer.make({
        span(options) {
          if (options.name === SNAPSHOT_SPAN && !snapshotStarted) {
            snapshotStarted = true;
            onSnapshot?.();
          }
          return new Tracer.NativeSpan(options);
        },
      });
      const resolution = yield* CreateExtension.previewOrApply(prepared, applyExecution).pipe(
        Effect.withTracer(tracer),
        Effect.withTracerEnabled(true),
      );
      expect(deriveOperationOutcome(resolution)).toBe("applied");
      expect(snapshotStarted).toBe(true);
    });

  // A creation the prior graph does not reach yet is inserted into the native
  // instruction files its prior output authority admits.
  it.effect("indexes a new knowledge bundle in the native instruction files", () => {
    const created = workspaceFor();
    return Effect.gen(function* () {
      yield* applyCreated("knowledge");
      for (const file of ["AGENTS.md", "CLAUDE.md"])
        expect(created.read(file)).toContain("| [review](knowledge/review/src/index.md) |");
    }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(created)));
  });

  for (const type of ["rule", "knowledge"] as const) {
    it.effect.each([false, true])(
      `new ${type} shares its published body until an external replacement %s`,
      (replace) => {
        const created = workspaceFor();
        const source = nodePath.join(
          created.root,
          type === "rule" ? "rules/review/src/RULE.md" : "knowledge/review/src/index.md",
        );
        const materializer =
          type === "rule"
            ? "RuleManager.materializeInstall"
            : "KnowledgeManager.materializeInstall";
        return Effect.gen(function* () {
          const recorder = yield* FileSystemRecorder;
          const candidate = yield* CreateExtension.prepare(createRequestFor(type, "review"));
          let before = -1;
          let after = -1;
          const tracer = Tracer.make({
            span(options) {
              if (options.name !== materializer) return new Tracer.NativeSpan(options);
              before = recorder.contentReads(source);
              return new (class extends Tracer.NativeSpan {
                override end(time: bigint, exit: Exit.Exit<unknown, unknown>) {
                  super.end(time, exit);
                  after = recorder.contentReads(source);
                  if (replace) {
                    const previous = fs.statSync(source);
                    const bytes = fs.readFileSync(source, "utf8");
                    const edited = bytes.replace("# review", "# change");
                    expect(edited).not.toBe(bytes);
                    fs.writeFileSync(source, edited);
                    fs.utimesSync(source, previous.atime, previous.mtime);
                  }
                }
              })(options);
            },
          });
          const outcome = yield* CreateExtension.previewOrApply(candidate, applyExecution).pipe(
            Effect.withTracer(tracer),
            Effect.withTracerEnabled(true),
          );
          expect(deriveOperationOutcome(outcome)).toBe("applied");
          expect(before).toBe(2); // Journal readback and independent admitted inspection.
          expect(after).toBe(before);
          expect(recorder.contentReads(source)).toBe(after + Number(replace));
          expect(fs.readFileSync(source, "utf8")).toContain(replace ? "# change" : "# review");
          if (type === "rule")
            expect(created.read("AGENTS.md")).toContain(replace ? "# change" : "# review");
        }).pipe(
          Effect.provide(
            Layer.provideMerge(
              NativeReadableFileVersionsTest,
              recordingAuthoringWorkspaceLayer(created),
            ),
          ),
        );
      },
    );
  }

  it.effect("preserves a settings edit made after the preflight through fresh writes", () => {
    const created = workspaceFor();
    const settingsPath = nodePath.join(created.root, "axm.json");
    return Effect.gen(function* () {
      yield* applyCreated("rule", () => {
        const current: unknown = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
        if (typeof current !== "object" || current === null) throw new Error("Expected settings");
        const edited = { $schema: "https://example.com/settings.json", ...current };
        fs.writeFileSync(settingsPath, `${JSON.stringify(edited, null, 2)}\n`);
      });
      expect(created.settings()).toMatchObject({
        $schema: "https://example.com/settings.json",
        owner: "@acme",
        rules: { review: "workspace" },
      });
    }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(created)));
  });
});
