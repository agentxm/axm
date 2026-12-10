// The artifact a unit planned settled reports, for each type it settles. It
// is kind-neutral: the canonical package path, never a native target, and no
// file count, so no tree is read to describe a unit that changes nothing.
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

/** Where each type's native output for the configured agent lives. */
const NATIVE: Readonly<Record<(typeof TYPES)[number], string>> = {
  skill: "entry .claude/skills/steady",
  subagent: "file .claude/agents/steady.md",
  rule: "region AGENTS.md",
  hook: "hook-registrations .claude/settings.json",
  knowledge: "region AGENTS.md",
};

it.effect(
  "reports the canonical package, change, scope, version, agents and native locations of each settled type",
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
          expect(steps.every((step) => step.settled !== undefined)).toBe(true);
          const shapes = Object.fromEntries(
            steps.map((step) => [
              step.key,
              {
                keys: Object.keys(step.artifact ?? {}).sort(),
                change: step.artifact?.change,
                scope: step.artifact?.scope,
                // The native output the configured agent reads, by kind and path.
                native: (step.artifact?.nativeLocations ?? [])
                  .filter((location) => location.configuredConsumers.includes("claude-code"))
                  .map(
                    (location) =>
                      `${location.address.kind} ${nodePath.relative(workspace.root, location.address.path)}`,
                  ),
                path: step.artifact?.path,
                version: step.artifact?.version,
                agents: step.artifact?.agents,
                source: step.artifact?.source,
              },
            ]),
          );
          const registryShape = (type: (typeof TYPES)[number]) => ({
            keys: [
              "agentOutcomes",
              "agents",
              "change",
              "nativeLocations",
              "path",
              "scope",
              "version",
            ],
            change: "unchanged",
            scope: "project",
            native: [NATIVE[type]],
            path: fileRegistryPackagePath(registry, toExtensionTypePlural(type), "steady"),
            version: "1.0.0",
            agents: ["claude-code"],
            source: undefined,
          });
          // A kind's reason and the observation's read as separate sentences.
          expect(
            steps
              .find((step) => step.key === "subagent:steady")
              ?.artifact?.agentOutcomes?.map(({ reason }) => reason),
          ).toEqual([
            "portable implementation for steady. Selected native units match desired content; runtime selection is unverified.",
          ]);
          expect(shapes).toEqual({
            ...Object.fromEntries(TYPES.map((type) => [`${type}:steady`, registryShape(type)])),
            "skill:vendored": {
              keys: [
                "agentOutcomes",
                "agents",
                "change",
                "nativeLocations",
                "path",
                "scope",
                "source",
              ],
              change: "unchanged",
              scope: "project",
              native: ["entry .claude/skills/vendored"],
              path: gitPackagePath(remote.url, "vendor/vendored"),
              version: undefined,
              agents: ["claude-code"],
              source: {
                type: "git",
                origin: remote.url,
                directory: "vendor/vendored",
                gitTreeHash: expect.any(String),
              },
            },
          });
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

it.effect(
  "a settled Hook update verifies a newly linked native reader before reporting convergence",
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
            configuredUpdateRequest({ type: "hook" }),
          );
          const good = yield* update;
          if (good._tag !== "Resolved")
            return expect.fail("Expected the settled Hook to be selected");
          expect(good.resolution.units).toEqual([expect.objectContaining({ state: "unchanged" })]);
          expect(good.resolution.failure).toBeUndefined();
          let linked = false;
          const tracer = Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options);
              if (!linked && span.name === "axm.verify.configured-agent-outcomes") {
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
            return expect.fail("Expected the settled Hook to be verified");
          expect(linked).toBe(true);
          expect(deriveOperationOutcome(outcome.resolution)).toBe("failed");
          expect(fs.readFileSync(native, "utf8")).toBe(before);
          expect(fs.readlinkSync(other)).toBe(native);
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "a settled Hook compares the current canonical executable again before declaring its configured outcome",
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
                span.name === "axm.verify.configured-agent-outcomes"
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
            configuredUpdateRequest({ type: "hook" }),
          ).pipe(Effect.withTracer(tracer), Effect.withTracerEnabled(true));
          if (resolved._tag !== "Resolved") return expect.fail("Expected the settled Hook outcome");
          expect(capturedBeforeOutcome).toBeGreaterThan(0);
          expect(count(changed)).toBeGreaterThan(0);
          expect(deriveOperationOutcome(resolved.resolution)).toBe("failed");
          expect(fs.readFileSync(script)).toEqual(changed);
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
