// A selection-only step reports the canonical package path for every type.
// It omits agent targets and file counts to avoid reading the installed tree.
import * as fs from "node:fs";
import { Hash } from "node:crypto";
import { vi } from "vitest";
import * as nodePath from "node:path";
import * as Tracer from "effect/Tracer";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  gitPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { makeGitSkillRepository } from "../../testing/git-repositories.js";
import { applyUpdateAcceptingExecutionChanges, configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const TYPES = ["skill", "subagent", "rule", "hook", "knowledge"] as const;

it.effect(
  "reports selection identity and provenance without installation or agent evidence",
  () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeInstallWorld({
            settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
          }),
        ),
        (world) => Effect.sync(world.cleanup),
      );
      const remote = yield* Effect.acquireRelease(
        makeGitSkillRepository({ name: "vendored" }),
        (remote) => Effect.sync(remote.cleanup),
      );
      const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
      const { workspace, registry } = world;
      yield* workspace.provide(
        Effect.gen(function* () {
          for (const type of TYPES) {
            if (type === "skill") registry.writeSkill("steady", accepted);
            if (type === "subagent") registry.writeSubagent("steady", accepted);
            if (type === "rule") registry.writeRule("steady", accepted);
            if (type === "hook") registry.writeHook("steady", accepted);
            if (type === "knowledge") registry.writeKnowledge("steady", accepted);
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type,
                subject: { kind: "source", source: `@acme/${toExtensionTypePlural(type)}/steady` },
              }),
            );
          }
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({ subject: { kind: "source", source: remote.url } }),
          );

          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
          expect(steps.every((step) => step.selectionOnly !== undefined)).toBe(true);
          for (const type of TYPES) {
            expect(steps.find((step) => step.key === `${type}:steady`)?.artifact).toEqual({
              change: "unchanged",
              scope: "project",
              path: fileRegistryPackagePath(registry, toExtensionTypePlural(type), "steady"),
              version: "1.0.0",
            });
          }
          expect(steps.find((step) => step.key === "skill:vendored")?.artifact).toEqual({
            change: "unchanged",
            scope: "project",
            path: gitPackagePath(remote.url, "vendor/vendored"),
            source: {
              type: "git",
              origin: remote.url,
              directory: "vendor/vendored",
              gitTreeHash: expect.any(String),
            },
          });
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

it.effect(
  "a reinstalled Hook update verifies a newly linked native reader before reporting convergence",
  () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeInstallWorld({ settings: { agents: ["claude-code", "gemini-cli"] } }),
        ),
        (world) => Effect.sync(world.cleanup),
      );
      const { registry, workspace } = world;
      const manifest = {
        owner: "@acme",
        name: "steady",
        type: "hook",
        version: "1.0.0",
        description: "Audit tool calls.",
        bindings: {
          audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" },
        },
        implementations: [
          ["claude-code", "PreToolUse"],
          ["gemini-cli", "BeforeTool"],
        ].map(([protocol, event]) => ({
          id: protocol,
          protocol,
          bindings: [
            {
              id: "audit",
              event,
              handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
            },
          ],
        })),
      };
      registry.writeHook("steady", [
        { version: "1.0.0", files: { "hook.json": JSON.stringify(manifest) } },
      ]);
      yield* workspace.provide(
        Effect.gen(function* () {
          const installed = yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "hook",
              subject: { kind: "source", source: "@acme/hooks/steady" },
            }),
          );
          expect(deriveOperationOutcome(installed)).toBe("applied");
          const native = nodePath.join(workspace.root, ".claude", "settings.json");
          const other = nodePath.join(workspace.root, ".gemini", "settings.json");
          const before = fs.readFileSync(native, "utf8");
          const update = applyUpdateAcceptingExecutionChanges(
            configuredUpdateRequest({ type: "hook", reinstall: true }),
          );
          const good = yield* update;
          if (good._tag !== "Resolved")
            return expect.fail("Expected the reinstalled Hook to be selected");
          expect(good.operationResult.units).toEqual([
            expect.objectContaining({ state: "unchanged" }),
          ]);
          expect(good.operationResult.failure).toBeUndefined();
          let linked = false;
          const tracer = Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options);
              if (!linked && span.name === "axm.verify.agent-output-statuses") {
                fs.renameSync(other, other + ".saved");
                fs.symlinkSync(native, other);
                linked = true;
              }
              return span;
            },
          });
          const outcome = yield* update.pipe(
            Effect.withTracer(tracer),
            Effect.withTracerEnabled(true),
          );
          if (outcome._tag !== "Resolved")
            return expect.fail("Expected the reinstalled Hook to be verified");
          expect(linked).toBe(true);
          expect(deriveOperationOutcome(outcome.operationResult)).toBe("failed");
          expect(fs.readFileSync(native, "utf8")).toBe(before);
          expect(fs.readlinkSync(other)).toBe(native);
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "a reinstalled Hook compares the current canonical executable again before declaring its configured outcome",
  () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() => makeInstallWorld({ settings: { agents: ["claude-code"] } })),
        (value) => Effect.sync(value.cleanup),
      );
      world.registry.writeHook("steady", [{ version: "1.0.0" }]);
      yield* world.workspace.provide(
        Effect.gen(function* () {
          const installed = yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "hook",
              subject: { kind: "source", source: "@acme/hooks/steady" },
            }),
          );
          expect(deriveOperationOutcome(installed)).toBe("applied");
          const script = nodePath.join(
            world.workspace.root,
            fileRegistryPackagePath(world.registry, "hooks", "steady"),
            "src",
            "hook.sh",
          );
          const original = fs.readFileSync(script);
          const changed = Buffer.from(original);
          changed[changed.length - 1] = changed.at(-1) === 10 ? 32 : 10;
          const hashes = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (spy) => Effect.sync(() => spy.mockRestore()),
          );
          const same = (value: unknown, bytes: Buffer) =>
            value instanceof Uint8Array && Buffer.compare(value, bytes) === 0;
          const count = (bytes: Buffer) =>
            hashes.mock.calls.filter(([part]) => same(part, bytes)).length;
          let capturedBeforeOutcome: number | undefined;
          const tracer = Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options);
              if (
                capturedBeforeOutcome === undefined &&
                span.name === "axm.verify.agent-output-statuses"
              ) {
                capturedBeforeOutcome = count(original);
                const previous = fs.statSync(script);
                fs.writeFileSync(script, changed);
                fs.utimesSync(script, previous.atime, previous.mtime);
              }
              return span;
            },
          });
          const resolved = yield* applyUpdateAcceptingExecutionChanges(
            configuredUpdateRequest({ type: "hook", reinstall: true }),
          ).pipe(Effect.withTracer(tracer), Effect.withTracerEnabled(true));
          if (resolved._tag !== "Resolved")
            return expect.fail("Expected the reinstalled Hook outcome");
          expect(capturedBeforeOutcome).toBeGreaterThan(0);
          expect(count(changed)).toBeGreaterThan(0);
          expect(deriveOperationOutcome(resolved.operationResult)).toBe("failed");
          expect(fs.readFileSync(script)).toEqual(changed);
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
