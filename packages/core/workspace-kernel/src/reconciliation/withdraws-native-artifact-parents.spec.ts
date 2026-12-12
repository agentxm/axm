import * as PlatformError from "effect/PlatformError";
import * as Option from "effect/Option";
import type * as Tracer from "effect/Tracer";
import * as Schema from "effect/Schema";
import { NativePlatformTest } from "../locations/testing.js";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { NativeWriteAuthority } from "../agent-adapters/index.js";
import { readContainerReceipts } from "../locations/index.js";
import { NativeWriteAuthorityLive } from "../projection/live.js";
import { codingAgentRepositoryLayer } from "../projection/testing.js";
import { reconcileAgentOutputs } from "./index.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import * as ConfigProvider from "effect/ConfigProvider";
import { WorkspaceStateTest } from "../workspace-state/testing.js";
import { projectionOutputDigest } from "../projection/index.js";
import {
  LOCKFILE_VERSION,
  LockfileSchema,
  emitLockfileToml,
  ProjectionUnitPathSchema,
  type Lockfile,
} from "../workspace-state/index.js";

const SUBAGENT_BYTES = "# Review\n";

export const specification = defineSpecification({
  requirement: "workspace/locations/withdraws-native-artifact-parents",
  title: "Native artifact cleanup retires only proven empty created parents",
  statement:
    "When desired-state or membership reconciliation withdraws an owned Skill or Subagent artifact, AXM shall retire its proven empty created ancestors while preserving preexisting directories and foreign children.",
  class: "functional",
  role: "supporting",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Real links, directories and persisted receipts distinguish exact created-container withdrawal from unowned ancestor deletion.",
  methods: ["example", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

// Both kinds retire parents through the same receipt withdrawal under their own
// unit; the Subagent row proves its unit retires the created parent.
const cases = [
  ["skill", "absent"],
  ["skill", "preexisting"],
  ["skill", "foreign-child"],
  ["skill", "replaced-before-admission"],
  ["skill", "reappeared-after-removal"],
  ["skill", "replaced-after-inventory"],
  ["skill", "recreated-link-after-inventory"],
  ["subagent", "absent"],
  ["subagent", "unreadable-output"],
] as const;

describe("native artifact parent withdrawal", () => {
  for (const [kind, parentState] of cases)
    it.effect(`${kind} preserves ${parentState} parent authority`, () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const directory = path.join(root, kind === "skill" ? ".claude/skills" : ".claude/agents");
        const target = path.join(directory, kind === "skill" ? "review" : "review.md");
        const source = path.join(root, "source");
        const inventoryReads: Array<{ stage: string; present: boolean }> = [];
        const phase = Effect.gen(function* () {
          let span: Tracer.AnySpan | undefined = Option.getOrUndefined(
            yield* Effect.option(Effect.currentSpan),
          );
          while (
            span?._tag === "Span" &&
            !["Sync.authorizeCleanup", "Sync.verifyCleanup"].includes(span.name)
          )
            span = Option.getOrUndefined(span.parent);
          return span?._tag === "Span" ? span.name : undefined;
        });
        let intervened = false;
        const beforePhysicalRead = Effect.gen(function* () {
          if (
            parentState !== "reappeared-after-removal" ||
            intervened ||
            (yield* phase) !== "Sync.verifyCleanup"
          )
            return;
          expect(yield* fs.exists(target)).toBe(false);
          intervened = true;
          yield* fs.symlink(source, target);
        });
        const observed: FileSystem.FileSystem = {
          ...fs,
          // The captured workspace view derives text reads from this byte reader.
          readFile: (name) =>
            parentState === "unreadable-output" && name === target
              ? Effect.fail(
                  PlatformError.systemError({
                    _tag: "PermissionDenied",
                    module: "FileSystem",
                    method: "readFile",
                  }),
                )
              : fs.readFile(name),
          lstat: (name) =>
            Effect.gen(function* () {
              if (
                (parentState === "replaced-after-inventory" ||
                  parentState === "recreated-link-after-inventory") &&
                name === target &&
                inventoryReads.length > 0 &&
                !intervened &&
                (yield* phase) === undefined
              ) {
                intervened = true;
                yield* fs.rename(target, target + "-original");
                yield* fs.symlink(
                  parentState === "recreated-link-after-inventory" ? source : root,
                  target,
                );
              }
              yield* beforePhysicalRead;
              return yield* fs.lstat(name);
            }),
          stat: (name) => beforePhysicalRead.pipe(Effect.andThen(fs.stat(name))),
          realPath: (name) => beforePhysicalRead.pipe(Effect.andThen(fs.realPath(name))),
          exists: (name) => beforePhysicalRead.pipe(Effect.andThen(fs.exists(name))),
          readDirectory: (name, options) =>
            Effect.gen(function* () {
              yield* beforePhysicalRead;
              const stage = yield* phase;
              if (name === directory && stage !== undefined)
                inventoryReads.push({ stage, present: yield* fs.exists(target) });
              return yield* fs.readDirectory(name, options);
            }),
        };
        yield* fs.makeDirectory(source);
        yield* fs.writeFileString(path.join(source, "SKILL.md"), "# Review\n");
        if (parentState === "preexisting" || parentState === "reappeared-after-removal")
          yield* fs.makeDirectory(directory, { recursive: true });
        // A Subagent file is deletion-eligible only with the recorded row of
        // AXM's last write; it carries no ownership text of its own.
        const lockfile: Lockfile = {
          lockfileVersion: LOCKFILE_VERSION,
          skills: {},
          projections: {
            subagents: {
              contract: 1,
              units: {
                [ProjectionUnitPathSchema.make(".claude/agents/review.md")]: {
                  output: yield* projectionOutputDigest(SUBAGENT_BYTES),
                },
              },
            },
          },
        };
        yield* fs.writeFileString(path.join(root, "axm.json"), JSON.stringify({ agents: [] }));
        yield* fs.writeFileString(
          path.join(root, "axm.lock"),
          emitLockfileToml(yield* Schema.encodeEffect(LockfileSchema)(lockfile)),
        );
        const workspace = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
            ),
          ),
        );
        const services = Layer.mergeAll(
          workspace,
          codingAgentRepositoryLayer([]),
          NativeWriteAuthorityLive.pipe(
            Layer.provide(Layer.merge(workspace, WorkspaceFileWriteLocksLive)),
          ),
        );
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const unit = JSON.stringify([
            kind === "skill" ? "skill-parent-directories" : "subagent-parent-directories",
            target,
          ]);
          const capture = yield* authority.captureCreatedDirectories({
            path: target,
            unit,
            eligible: true,
          });
          const createdDirectories = yield* authority.createParentDirectories(target);
          if (kind === "skill") yield* fs.symlink(source, target);
          else yield* fs.writeFileString(target, SUBAGENT_BYTES);
          yield* authority.recordCreatedDirectories({ capture, createdDirectories });
          if (parentState === "foreign-child")
            yield* fs.writeFileString(path.join(directory, "personal.txt"), "keep\n");
          const selection: Parameters<typeof reconcileAgentOutputs>[0] = {
            desiredAgentIds: new Set(),
            expectedNames: {
              skill: new Set(),
              subagent: new Set(),
              hook: new Set(),
              "mcp-server": new Set(),
            },
            authority: {
              expectedSkillSources: { review: [source] },
              expectedSubagentNames: new Set(["review"]),
              declaredMcpNames: new Set<string>(),
              expectedHooks: [],
              expectedRegions: { rule: [], knowledge: [] },
            },
          };
          if (parentState === "unreadable-output") {
            const failure = yield* reconcileAgentOutputs(selection).pipe(Effect.flip);
            expect(failure).toMatchObject({ _tag: "OperationRefused" });
            expect(yield* fs.readFileString(target)).toBe(SUBAGENT_BYTES);
            return;
          }
          if (parentState === "replaced-before-admission") {
            const plan = yield* reconcileAgentOutputs({ ...selection, dryRun: true });
            expect(plan.removedPaths).toContain(target);
            yield* fs.remove(target);
            yield* fs.writeFileString(target, "foreign content");
            const applied = yield* reconcileAgentOutputs(selection);
            expect(applied.removedPaths).not.toContain(target);
            expect(yield* fs.readFileString(target)).toBe("foreign content");
            expect(inventoryReads).toEqual([{ stage: "Sync.authorizeCleanup", present: true }]);
            return;
          }
          if (
            parentState === "replaced-after-inventory" ||
            parentState === "recreated-link-after-inventory"
          ) {
            const result = yield* reconcileAgentOutputs(selection).pipe(Effect.result);
            expect(intervened).toBe(true);
            expect(yield* fs.readLink(target + "-original")).toBe(source);
            expect(result._tag).toBe("Failure");
            expect(yield* fs.readLink(target)).toBe(
              parentState === "recreated-link-after-inventory" ? source : root,
            );
            return;
          }
          const admitted = { stage: "Sync.authorizeCleanup", present: true };

          if (parentState === "reappeared-after-removal") {
            const applied = yield* reconcileAgentOutputs(selection);
            expect(applied.removedPaths).not.toContain(target);
            expect(applied.preservedPaths).toContain(target);
            expect(applied.nativeLocations).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  address: { kind: "entry", path: target },
                  state: "retained",
                  ownership: "unverified",
                }),
              ]),
            );
            expect(intervened).toBe(true);
            expect(yield* fs.readLink(target)).toBe(source);
            expect(inventoryReads).toEqual([
              admitted,
              { stage: "Sync.verifyCleanup", present: true },
            ]);
            return;
          }
          const result = yield* reconcileAgentOutputs(selection);
          expect(result.removedPaths).toContain(target);
          // When the exact entry is absent, the postcondition needs no parent-directory inventory.
          expect(inventoryReads).toEqual([admitted]);
          if (kind === "subagent")
            expect(result.rowChanges).toEqual([
              { kind: "subagents", path: ".claude/agents/review.md", row: undefined },
            ]);
          expect(result.nativeLocations).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                address: { kind: kind === "skill" ? "entry" : "file", path: target },
                state: "removed",
                ownership: "absent",
              }),
            ]),
          );
          expect(yield* fs.exists(target)).toBe(false);
          expect(yield* fs.readFileString(path.join(source, "SKILL.md"))).toBe("# Review\n");
          expect(yield* fs.exists(directory)).toBe(parentState !== "absent");
          if (parentState === "foreign-child")
            expect(yield* fs.readFileString(path.join(directory, "personal.txt"))).toBe("keep\n");
          else expect((yield* readContainerReceipts(path.join(root, ".axm"))).entries).toEqual([]);
        }).pipe(Effect.provide(services), Effect.provideService(FileSystem.FileSystem, observed));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
    );
});
