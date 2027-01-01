/**
 * Post-write verification outcomes inside a closure.
 *
 * A closure verifies its native outputs after its last write. A required
 * output another writer changes after the write is refused and retained, and
 * a required native file that cannot be read back fails the closure and
 * restores it. These run real managers over a real temporary workspace.
 */
import { layerScopedTempDirectories } from "@agentxm/test-support";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import { captureCopiedDirectory } from "@agentxm/workspace-kernel/locations";
import { makeRegistrySkillLockEntry } from "@agentxm/workspace-kernel/workspace-state/testing";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";
import * as Effect from "effect/Effect";
import type * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as PlatformError from "effect/PlatformError";
import * as Tracer from "effect/Tracer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { WorkspaceRecords, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { HookManager, RuleManager, SkillManager } from "@agentxm/workspace-kernel/materialization";
import { applyPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { SyncWorkspace } from "./sync-workspace.js";
import {
  applySync,
  expectResolved,
  makeFileRegistry,
  makeSyncFixture,
  syncRequest,
  type SyncFixture,
} from "../testing/sync-fixture.js";
import {
  writeLocalHookPackage,
  writeLocalSkillPackage,
  writeLocalSubagentPackage,
  writeMinimalPackage,
} from "../testing/local-packages.js";

const parentOf = (span: Tracer.AnySpan): Tracer.AnySpan | undefined =>
  span._tag === "Span" ? Option.getOrUndefined(span.parent) : undefined;

const operationPhase = (span: Tracer.AnySpan | undefined) => {
  for (let current = span; current !== undefined; current = parentOf(current))
    if (current instanceof Tracer.NativeSpan && current.name === "axm.operation.phase")
      return String(current.attributes.get("axm.operation.phase"));
  return "none";
};

/**
 * One observed invocation: test interventions at span boundaries, and a
 * workspace `FileSystem` whose reads the test can mark unreadable.
 */
const makeObservation = () => {
  const hooks: {
    started?: (span: Tracer.NativeSpan) => void;
    ended?: (span: Tracer.NativeSpan) => void;
    failRead?: (path: string) => boolean;
    onRead?: (file: string, span: Tracer.AnySpan) => void;
    onDirectory?: (file: string, span: Tracer.AnySpan) => void;
    onStat?: (file: string, span: Tracer.AnySpan) => void;
    onLink?: (file: string, spelling: string, span: Tracer.AnySpan) => void;
  } = {};
  class ObservedSpan extends Tracer.NativeSpan {
    override end(endTime: bigint, exit: Exit.Exit<unknown, unknown>) {
      const open = this.status._tag === "Started";
      super.end(endTime, exit);
      if (open) hooks.ended?.(this);
    }
  }
  const tracer = Tracer.make({
    span(options) {
      const span = new ObservedSpan(options);
      hooks.started?.(span);
      return span;
    },
  });
  const fileSystemLayer = Layer.effect(
    FileSystem.FileSystem,
    Effect.gen(function* () {
      const base = yield* FileSystem.FileSystem;
      // A read the test marks unreadable fails as the platform reports a denied read.
      return FileSystem.make({
        ...base,
        stat: (target) =>
          base.stat(target).pipe(
            Effect.tap(() =>
              Effect.gen(function* () {
                if (hooks.onStat === undefined) return;
                const span = yield* Effect.option(Effect.currentSpan);
                if (Option.isSome(span)) hooks.onStat(target, span.value);
              }),
            ),
          ),
        readLink: (target) =>
          base.readLink(target).pipe(
            Effect.tap((spelling) =>
              Effect.gen(function* () {
                if (hooks.onLink === undefined) return;
                const span = yield* Effect.option(Effect.currentSpan);
                if (Option.isSome(span)) hooks.onLink(target, spelling, span.value);
              }),
            ),
          ),
        readDirectory: (path, options) =>
          Effect.gen(function* () {
            if (hooks.onDirectory !== undefined) {
              const span = yield* Effect.option(Effect.currentSpan);
              if (Option.isSome(span)) hooks.onDirectory(path, span.value);
            }
            return yield* base.readDirectory(path, options);
          }),
        readFile: (path) =>
          Effect.suspend(() =>
            hooks.failRead?.(path) === true
              ? Effect.fail(
                  PlatformError.systemError({
                    _tag: "PermissionDenied",
                    module: "FileSystem",
                    method: "readFile",
                    pathOrDescriptor: path,
                  }),
                )
              : hooks.onRead === undefined
                ? base.readFile(path)
                : Effect.gen(function* () {
                    const span = yield* Effect.option(Effect.currentSpan);
                    if (Option.isSome(span)) hooks.onRead?.(path, span.value);
                    return yield* base.readFile(path);
                  }),
          ),
      });
    }),
  ).pipe(Layer.provide(layerScopedTempDirectories), Layer.provide(NodeServices.layer));
  const observed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.withTracer(tracer),
      Effect.withTracerEnabled(true),
      // Operation phases and manager checks are spanned only while work is observed.
      Effect.provideService(CurrentWorkObserver, {
        record: () => undefined,
        detailSelected: () => false,
      }),
    );
  return { hooks, fileSystemLayer, observed };
};

type Observation = ReturnType<typeof makeObservation>;

const provideObserved =
  (observation: Observation) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    // The observed file system replaces the platform one beneath every fixture layer.
    effect.pipe(Effect.provide(Layer.merge(NodeServices.layer, observation.fileSystemLayer)));

const describeOutcome = (result: {
  readonly units: ReadonlyArray<{
    readonly id: string;
    readonly state: string;
    readonly disposition?: string;
    readonly error?: { readonly category: string; readonly detail: string };
  }>;
  readonly failure?: { readonly category: string; readonly detail: string };
}) => ({
  units: result.units.map((unit) => ({
    id: unit.id,
    state: unit.state,
    ...(unit.disposition === undefined ? {} : { disposition: unit.disposition }),
    ...(unit.error === undefined
      ? {}
      : { category: unit.error.category, detail: unit.error.detail }),
  })),
  ...(result.failure === undefined
    ? {}
    : { failure: { category: result.failure.category, detail: result.failure.detail } }),
});

describe("Post-write verification outcomes", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "shares named presence between inventory and manager readers and rechecks a removed package",
    () => {
      const workspace = makeSyncFixture({
        settings: { owner: "@acme", agents: [], skills: { review: "workspace" } },
      });
      cleanups.push(workspace.cleanup);
      const root = nodePath.join(workspace.root, "skills", "review");
      writeMinimalPackage(root, "skill", { name: "review" });
      const observation = makeObservation();
      const reads: string[] = [];
      const directories: string[] = [];
      observation.hooks.onRead = (file) => {
        reads.push(file);
      };
      observation.hooks.onDirectory = (file) => {
        directories.push(file);
      };
      const read = workspaceQuery(
        Effect.gen(function* () {
          const records = yield* WorkspaceRecords;
          const manager = yield* SkillManager;
          const name = "review";
          const [row, concurrent] = yield* Effect.all(
            [
              records.installation("skill", name),
              manager.isInstalled({ target: { type: "skill", name } }),
            ],
            { concurrency: 2 },
          );
          const sequential = yield* manager.isInstalled({ target: { type: "skill", name } });
          return [row?.installed, concurrent, sequential];
        }),
      );
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              expect(yield* read).toEqual([true, true, true]);
              const manifest = nodePath.join(root, "skill.json");
              expect(reads.filter((file) => file === manifest)).toHaveLength(1);
              expect(directories).not.toContain(nodePath.join(workspace.root, "agent_extensions"));
              fs.rmSync(root, { recursive: true });
              reads.length = 0;
              directories.length = 0;
              expect(yield* read).toEqual([false, false, false]);
              expect(reads.filter((file) => file === manifest)).toHaveLength(1);
              // A missing canonical directory leaves native installations and scanner diagnostics to check.
              expect(
                directories.filter(
                  (file) => file === nodePath.join(workspace.root, "agent_extensions"),
                ),
              ).toHaveLength(1);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect(
    "locates unconfigured Subagents without opening a reached sibling or unrelated native file",
    () => {
      const reached = "agent_extensions/registry.agentxm.ai/@acme/skills/existing";
      const manifest = (name: string) =>
        JSON.stringify({ type: "subagent", owner: "@acme", name, version: "1.0.0" });
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { existing: "@acme/skills/existing" },
        },
        lockfile: {
          skills: {
            existing: makeRegistrySkillLockEntry({
              owner: decodeHandleSync("@acme"),
              name: "existing",
            }),
          },
        },
        files: {
          [`${reached}/subagent.json`]: manifest("embedded"),
          "agent_extensions/other/path/subagent.json": manifest("alternate"),
          "subagents/authored/subagent.json": manifest("authored"),
          ".claude/agents/Local User.md": "Native only",
          ".claude/agents/unrelated.md": "Other",
        },
      });
      cleanups.push(workspace.cleanup);
      const observation = makeObservation();
      const reads: string[] = [];
      observation.hooks.onRead = (file) => {
        reads.push(nodePath.relative(workspace.root, file).split(nodePath.sep).join("/"));
      };
      return workspace
        .provide(
          observation.observed(
            workspaceQuery(
              Effect.gen(function* () {
                const records = yield* WorkspaceRecords;
                for (const name of ["alternate", "authored", "local-user"])
                  expect((yield* records.installation("subagent", name))?.installed, name).toBe(
                    true,
                  );
                expect(yield* records.installation("subagent", "embedded")).toBeUndefined();
                expect(reads).toContain(".claude/agents/Local User.md");
                expect(reads).not.toContain(`${reached}/subagent.json`);
                expect(reads).not.toContain(".claude/agents/unrelated.md");
                expect(
                  (yield* records.rows("subagent")).some((row) => row.name === "unrelated"),
                ).toBe(true);
              }),
            ),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect("locates unconfigured native Skills without opening reached packages", () => {
    const base = "agent_extensions/registry.agentxm.ai/@acme/skills";
    const body = "---\nname: alias\n---\nLinked\n";
    const owner = decodeHandleSync("@acme");
    const manifest = (name: string) =>
      JSON.stringify({ type: "skill", owner, name, version: "1.0.0" });
    const workspace = makeSyncFixture({
      settings: {
        owner,
        agents: ["claude-code"],
        skills: { linked: "@acme/skills/linked", other: "@acme/skills/other" },
      },
      lockfile: {
        skills: {
          linked: makeRegistrySkillLockEntry({ owner, name: "linked" }),
          other: makeRegistrySkillLockEntry({ owner, name: "other" }),
        },
      },
      files: {
        [`${base}/linked/skill.json`]: manifest("from-source"),
        [`${base}/linked/src/SKILL.md`]: body,
        [`${base}/other/skill.json`]: manifest("embedded"),
        [`${base}/other/src/SKILL.md`]: "Other",
        ".claude/skills/native/SKILL.md": "Native",
        ".agents/skills/alias/SKILL.md": body,
      },
    });
    cleanups.push(workspace.cleanup);
    const source = nodePath.join(workspace.root, base, "linked/src");
    const copy = nodePath.join(workspace.root, ".agents/skills/alias");
    fs.symlinkSync(source, nodePath.join(workspace.root, ".claude/skills/alias"), "dir");
    const observation = makeObservation();
    const reads: string[] = [];
    observation.hooks.onRead = (file) => {
      reads.push(nodePath.relative(workspace.root, file).split(nodePath.sep).join("/"));
    };
    let probedUnselected = false;
    observation.hooks.onStat = (file) => {
      if (file === nodePath.join(workspace.root, ".claude/skills/native")) probedUnselected = true;
    };
    const check = workspaceQuery(
      Effect.gen(function* () {
        const records = yield* WorkspaceRecords;
        const alias = yield* records.installation("skill", "alias");
        expect(alias?.installed).toBe(true);
        expect(alias?.paths).toEqual([
          nodePath.join(".agents", "skills", "alias"),
          nodePath.join(".claude", "skills", "alias"),
        ]);
        for (const name of ["from-source", "embedded"])
          expect(yield* records.installation("skill", name), name).toBeUndefined();
        expect(reads).not.toContain(`${base}/linked/skill.json`);
        expect(reads).not.toContain(`${base}/other/skill.json`);
        expect(probedUnselected).toBe(false);
        const rows = yield* records.rows("skill");
        expect(rows.find((row) => row.name === "alias")).toMatchObject({
          paths: alias?.paths,
          management: "unmanaged",
        });
        expect(probedUnselected).toBe(true);
        expect(rows.some((row) => row.name === "native")).toBe(true);
        expect(reads).toContain(`${base}/other/skill.json`);
      }),
    );
    return Effect.gen(function* () {
      expect(Option.isSome(yield* captureCopiedDirectory(copy, source))).toBe(true);
      yield* workspace.provide(observation.observed(check));
    }).pipe(provideObserved(observation));
  });

  it.effect("verifies restored Subagents without opening unrelated package manifests", () => {
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        subagents: { reviewer: "./vendor/reviewer", planner: "workspace" },
      },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSubagentPackage(workspace.root, { name: "reviewer" });
    writeMinimalPackage(nodePath.join(workspace.root, "subagents/planner"), "subagent", {
      name: "planner",
    });
    const unrelated = writeMinimalPackage(
      nodePath.join(workspace.root, "agent_extensions/unrelated"),
      "skill",
      { name: "unrelated" },
    );
    const observation = makeObservation();
    const reads: string[] = [];
    observation.hooks.onRead = (file, span) => {
      for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
        if (at._tag === "Span" && at.name === "axm.verify.required-native-outputs")
          reads.push(file);
      }
    };
    return workspace
      .provide(
        observation.observed(
          Effect.gen(function* () {
            const candidate = yield* SyncWorkspace.prepare(syncRequest());
            if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a restore plan");
            const result = yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
            for (const name of ["planner", "reviewer"]) {
              expect(result.units.find((unit) => unit.id === `subagent:${name}`)?.state).toBe(
                "committed",
              );
              expect(workspace.exists(`.claude/agents/${name}.md`)).toBe(true);
              expect(
                reads.some((file) => file.endsWith(nodePath.join(name, "src", `${name}.md`))),
              ).toBe(true);
            }
            expect(reads).not.toContain(nodePath.join(unrelated, "skill.json"));
          }),
        ),
      )
      .pipe(provideObserved(observation));
  });

  it.effect("refuses an edit to a selected input during sync preflight verification", () => {
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], skills: { review: "./vendor/review" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });
    const observation = makeObservation();
    const settingsPath = nodePath.join(workspace.root, "axm.json");
    const reads: string[] = [];
    let edited: ReturnType<SyncFixture["snapshot"]> | undefined;
    observation.hooks.started = (span) => {
      if (span.name !== "SyncWorkspace.verifyPreflight") return;
      workspace.writeSettings({ owner: "@acme", agents: ["cursor"], skills: {} });
      edited = workspace.snapshot();
    };
    observation.hooks.onRead = (file, span) => {
      if (file !== settingsPath) return;
      const owners: string[] = [];
      for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
        if (at._tag === "Span") owners.push(at.name);
      }
      reads.push(owners.join(" > "));
    };
    return workspace
      .provide(
        observation.observed(
          Effect.gen(function* () {
            const failure = yield* Effect.flip(SyncWorkspace.prepare(syncRequest()));
            expect(failure).toMatchObject({
              category: "conflict",
              detail: "Workspace observations changed during sync planning; retry the command",
            });
            expect(
              reads.filter((read) => read.includes("SyncWorkspace.verifyPreflight")),
            ).toHaveLength(1);
            expect(
              reads.filter(
                (read) =>
                  read.includes("SyncWorkspace.prepare") &&
                  !read.includes("SyncWorkspace.verifyPreflight"),
              ),
              JSON.stringify(reads),
            ).toHaveLength(1);
            expect(edited).toBeDefined();
            expect(workspace.snapshot()).toEqual(edited);
          }),
        ),
      )
      .pipe(provideObserved(observation));
  });

  it.effect("a byte-only settings edit refuses sync at preflight and under the real lock", () => {
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", skills: { review: "./vendor/review" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });
    const settings = nodePath.join(workspace.root, "axm.json");
    const holder = nodePath.join(
      workspace.root,
      ".axm",
      "tmp",
      "workspace-transition.lock",
      "holder.json",
    );
    const observation = makeObservation();
    const reads: boolean[] = [];
    let sourceRead = false;
    let edited: ReturnType<SyncFixture["snapshot"]> | undefined;
    observation.hooks.onRead = (path) => {
      if (path === nodePath.join(workspace.root, "vendor", "review", "skill.json"))
        sourceRead = true;
      if (path !== settings || !sourceRead) return;
      reads.push(fs.existsSync(holder));
      if (edited === undefined) {
        fs.appendFileSync(settings, "\n");
        edited = workspace.snapshot();
      }
    };
    return workspace
      .provide(
        observation.observed(
          Effect.gen(function* () {
            const refused = yield* Effect.flip(SyncWorkspace.prepare(syncRequest()));
            expect(refused).toMatchObject({ category: "conflict" });
            expect(reads).toEqual([false]);
            expect(workspace.snapshot()).toEqual(edited);

            const candidate = yield* SyncWorkspace.prepare(syncRequest());
            if (candidate._tag !== "SyncWorkspace")
              return yield* Effect.die("expected a Skill install");
            reads.length = 0;
            fs.appendFileSync(settings, " ");
            const beforeApply = workspace.snapshot();
            const result = yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
            expect(result.blocking?.class).toBe("stale-candidate");
            expect(reads).toEqual([true]);
            expect(workspace.snapshot()).toEqual(beforeApply);
          }),
        ),
      )
      .pipe(provideObserved(observation));
  });

  it.effect(
    "renders realized Skill targets without rereading membership before independent verification",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const observation = makeObservation();
      // The unrelated physical package would be discovered by a whole-install-root inventory.
      const unrelated = nodePath.join(workspace.root, "agent_extensions", "unrelated");
      writeMinimalPackage(unrelated, "skill", { name: "unrelated" });
      const validationDirectories: string[] = [];
      const confirmedDirectories: string[] = [];
      const validationFiles: string[] = [];
      const verifying = (span: Tracer.AnySpan) => {
        if (operationPhase(span) !== "apply") return false;
        for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
          if (
            at._tag === "Span" &&
            at.name === "axm.observation.phase" &&
            at.attributes.get("axm.observation.boundary") === "verification"
          )
            return true;
        }
        return false;
      };
      observation.hooks.onStat = (file, span) => {
        if (
          verifying(span) &&
          fs.existsSync(
            nodePath.join(workspace.root, ".axm/tmp/workspace-transition.lock/holder.json"),
          )
        )
          confirmedDirectories.push(file);
      };
      observation.hooks.onDirectory = (directory, span) => {
        if (verifying(span)) validationDirectories.push(directory);
      };
      const owners: Array<string> = [];
      const materializerEntryReads: string[] = [];
      const innerPresenceFiles: string[] = [];
      observation.hooks.onRead = (file, span) => {
        if (verifying(span)) {
          validationFiles.push(file);
          for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
            if (at._tag === "Span" && at.name === "SkillManager.isInstalled")
              innerPresenceFiles.push(file);
          }
        }
        if (
          file !== nodePath.join(workspace.root, "axm.json") ||
          !fs.existsSync(
            nodePath.join(workspace.root, ".axm/tmp/workspace-transition.lock/holder.json"),
          )
        )
          return;
        const path: Array<string> = [];
        for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at))
          if (at._tag === "Span") path.push(at.name);
        if (
          path.includes("SkillManager.materializeInstall") &&
          path.includes("SettingsReader.entries")
        )
          materializerEntryReads.push(
            path.includes("axm.skill.select-placement-sources") ? "selected-source" : "later",
          );
        if (!path.includes("SettingsReader.configuredAgents") || !path.includes("Plan.applyPlan"))
          return;
        owners.push(
          path.includes("SkillManager.materializeInstall")
            ? "install"
            : path.includes("axm.observation.phase")
              ? "observation"
              : "render",
        );
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const candidate = yield* SyncWorkspace.prepare(syncRequest());
              if (candidate._tag === "AlreadyReconciled")
                throw new Error("Expected a restore plan");
              const result = yield* SyncWorkspace.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              );
              const artifact = result.units.find((unit) => unit.id === "skill:review")?.artifact;
              expect(artifact?.agents).toContain("claude-code");
              expect(artifact?.targets?.map((target) => target.path)).toContain(
                ".claude/skills/review",
              );
              expect(
                artifact?.nativeLocations?.some((unit) =>
                  unit.address.path.endsWith("/.claude/skills/review"),
                ),
              ).toBe(true);
              expect(workspace.exists(".claude/skills/review/SKILL.md")).toBe(true);
              const canonicalSource = fs.realpathSync(
                nodePath.join(workspace.root, ".claude/skills/review"),
              );
              expect(confirmedDirectories.filter((target) => target === canonicalSource)).toEqual([
                canonicalSource,
              ]);
              expect(owners).toEqual(["install", "observation"]);
              expect(materializerEntryReads).toEqual(["selected-source"]);
              expect(innerPresenceFiles.some((file) => file.endsWith("/review/skill.json"))).toBe(
                true,
              );
              expect(
                innerPresenceFiles.filter((file) =>
                  ["axm.json", "axm.lock"].includes(nodePath.basename(file)),
                ),
              ).toEqual([]);
              expect(
                validationFiles.some((file) => file.endsWith("/review/skill.json")),
                JSON.stringify(validationFiles),
              ).toBe(true);
              expect(
                validationFiles.some((file) => file.startsWith(unrelated + nodePath.sep)),
              ).toBe(false);
              expect(validationDirectories).not.toContain(nodePath.dirname(unrelated));
              expect(validationDirectories).not.toContain(unrelated);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  const inspectAcrossNativeChange = (boundary: "unchanged" | "retirement" | "placement") => {
    const removal = boundary === "retirement";
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], skills: { review: "./vendor/review" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });
    const observation = makeObservation();
    const resolve = Effect.gen(function* () {
      const candidate = yield* SyncWorkspace.prepare(syncRequest());
      if (candidate._tag === "AlreadyReconciled")
        return yield* Effect.die("Expected a missing projection");
      return yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
    });
    return workspace
      .provide(
        observation.observed(
          Effect.gen(function* () {
            yield* resolve;
            const selected = nodePath.join(workspace.root, ".claude", "skills", "review");
            const source = fs.realpathSync(selected);
            const body = nodePath.join(source, "SKILL.md");
            const before = fs.readFileSync(body, "utf8");
            const after = before + "\nUpdated independently during native retirement.\n";
            const legacy = nodePath.join(nodePath.dirname(selected), "previous-name");
            const managed = nodePath.join(workspace.root, ".agents", "skills", "review");
            for (const target of [selected, managed]) {
              if (fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink())
                fs.unlinkSync(target);
            }
            if (removal) fs.symlinkSync(source, legacy);
            let inventory = false;
            let changed = false;
            const seen: string[] = [];
            const beforePlacement: string[] = [];
            let materialized = false;
            const materializedBodies: string[] = [];
            const hasOwner = (span: Tracer.AnySpan, name: string) => {
              for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
                if (at._tag === "Span" && at.name === name) return true;
              }
              return false;
            };
            observation.hooks.started = (span) => {
              if (
                span.name === "axm.projection.skill-inventory" &&
                hasOwner(span, "SkillManager.materializeInstall")
              )
                inventory = true;
            };
            observation.hooks.ended = (span) => {
              if (span.name === "SkillManager.materializeInstall") materialized = true;
              const selectedBoundary = removal
                ? span.name === "axm.projection.skill-inventory"
                : boundary === "placement" && span.name === "axm.publish.skill-artifact";
              if (
                selectedBoundary &&
                !changed &&
                hasOwner(span, "SkillManager.materializeInstall")
              ) {
                fs.writeFileSync(body, after);
                changed = true;
              }
            };
            observation.hooks.onRead = (file, span) => {
              if (file !== body) return;
              const bytes = fs.readFileSync(body, "utf8");
              if (hasOwner(span, "SkillManager.materializeInstall"))
                (inventory ? seen : beforePlacement).push(bytes);
              if (materialized) materializedBodies.push(bytes);
            };
            const result = yield* resolve;
            const unit = describeOutcome(result).units.find((unit) => unit.id === "skill:review");
            if (boundary !== "unchanged") {
              expect(unit).toMatchObject({
                state: "failed",
                disposition: "restored",
                category: "conflict",
              });
              expect(unit?.detail).toContain("does not reproduce the accepted content");
            } else {
              expect(unit?.state).toBe("committed");
            }
            expect(inventory).toBe(true);
            expect(changed).toBe(boundary !== "unchanged");
            if (boundary === "placement") expect(beforePlacement).toContain(before);
            expect(seen).toEqual([boundary === "placement" ? after : before]);
            // The first independent body read after the materializer returns supplies
            // the accepted local content check, before any failure cleanup reads.
            expect(materializedBodies[0]).toBe(changed ? after : before);
            expect(fs.readFileSync(body, "utf8")).toBe(changed ? after : before);
            if (!changed) expect(fs.realpathSync(selected)).toBe(source);
          }),
        ),
      )
      .pipe(provideObserved(observation));
  };

  it.effect.each([false, true])(
    "Skill ownership reads one native body and accepted package integrity detects a later edit, retirement %s",
    (removal) => inspectAcrossNativeChange(removal ? "retirement" : "unchanged"),
  );
  it.effect(
    "fresh Skill ownership after placing native links detects a competing canonical body edit",
    () => inspectAcrossNativeChange("placement"),
  );

  it.effect.each(["rule", "hook"] as const)(
    "reads the desired graph and %s placement declarations once before returning the observed plans",
    (kind) => {
      const key = kind === "rule" ? "rules" : "hooks";
      const workspace = makeSyncFixture({ settings: { owner: "@acme", agents: ["claude-code"] } });
      cleanups.push(workspace.cleanup);
      writeMinimalPackage(nodePath.join(workspace.root, key, "review"), kind, { name: "review" });
      const observation = makeObservation();
      const docs: Array<{
        readonly file: string;
        readonly phase: string | undefined;
        readonly owners: string[];
      }> = [];
      observation.hooks.onRead = (file, span) => {
        if (
          ![
            nodePath.join(workspace.root, "axm.json"),
            nodePath.join(workspace.root, "axm.lock"),
          ].includes(file)
        )
          return;
        const owners: string[] = [];
        let query = false;
        let phase: string | undefined;
        let readback = false;
        for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
          if (at._tag !== "Span") continue;
          owners.push(at.name);
          if (at.name === "test.select-placement") query = true;
          if (at.name === "AcceptedResolutionWriter.managedOutputRows") readback = true;
          if (at.name === "axm.observation.phase") phase ??= at.spanId;
        }
        if (query && !readback) docs.push({ file: nodePath.basename(file), phase, owners });
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const manager = kind === "rule" ? yield* RuleManager : yield* HookManager;
              const run = manager
                .observedProjectionPlans(undefined, (observed) =>
                  observed.take.pipe(
                    Effect.map((parts) =>
                      Option.getOrElse(parts, () => []).flatMap(
                        (part) => part.expectedContributors,
                      ),
                    ),
                  ),
                )
                .pipe(Effect.withSpan("test.select-placement"));
              const runWith = (enabled: boolean) =>
                Effect.gen(function* () {
                  workspace.writeSettings({
                    owner: "@acme",
                    agents: ["claude-code"],
                    [key]: { review: { source: "workspace", enabled } },
                  });
                  workspace.writeFile(
                    "axm.lock",
                    enabled ? "# first edit\nversion = 1\n" : "# second edit\nversion = 1\n",
                  );
                  docs.length = 0;
                  const expected = yield* run;
                  expect(docs, JSON.stringify(docs)).toHaveLength(2);
                  expect(docs.map((d) => d.file).sort()).toEqual(["axm.json", "axm.lock"]);
                  expect(docs[0]?.phase).toBeDefined();
                  expect(docs[0]?.phase).toBe(docs[1]?.phase);
                  return expected;
                });
              const enabled = yield* runWith(true);
              const disabled = yield* runWith(false);
              expect(enabled.length).toBeGreaterThan(0);
              expect(disabled).toEqual([]);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect(
    "shares the Pack transaction across member restores without readmitting both documents",
    () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      for (const name of ["review", "lint"]) {
        registry.writeSkill(name, [{ version: "1.0.0", body: "Review." }]);
      }
      registry.writePack("checks", [
        {
          version: "1.0.0",
          dependencies: { "@acme/skills/review": "^1.0.0", "@acme/skills/lint": "^1.0.0" },
        },
      ]);
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          defaultRegistry: "test",
          sources: [registry.source],
          packs: { checks: "test:@acme/packs/checks" },
        },
      });
      cleanups.push(workspace.cleanup);
      const observation = makeObservation();
      const documents: string[] = [];
      const members: string[][] = [];
      observation.hooks.ended = (span) => {
        if (span.name !== "axm.publish.snapshot") return;
        // Each actual document write must still admit its own destination.
        const parent = parentOf(span);
        if (parent?._tag === "Span" && parent.name === "axm.publish.document") return;
        const file = span.attributes.get("axm.native.workspace-entry");
        if (file === "axm.json" || file === "axm.lock") documents.push(file);
      };
      observation.hooks.started = (span) => {
        if (span.name === "PackManager.materializeInstall") {
          expect(documents).toEqual(expect.arrayContaining(["axm.json", "axm.lock"]));
          documents.length = 0;
        }
        if (span.name === "SkillManager.materializeInstall") members.push([...documents]);
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const result = expectResolved(yield* applySync());
              expect(result.units.map((unit) => unit.state)).toEqual(["committed"]);
              expect(members).toEqual([[], []]);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect.each(["axm.json", "axm.lock"] as const)(
    "Skill source selection refuses a competing %s edit after its closure captured both rollback preimages",
    (document) => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
        lockfile: { skills: {} },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const observation = makeObservation();
      const backed = new Set<string>();
      const foreign = document === "axm.json" ? "{invalid settings" : "broken = [";
      let injected = false;
      let opened = false;
      let published = false;
      observation.hooks.ended = (span) => {
        if (
          span.name === "axm.publish.snapshot" &&
          span.status._tag === "Ended" &&
          span.status.exit._tag === "Success"
        ) {
          const file = span.attributes.get("axm.native.workspace-entry");
          if (typeof file === "string") backed.add(file);
        }
      };
      observation.hooks.started = (span) => {
        if (
          span.name === "SkillManager.materializeInstall" &&
          !injected &&
          operationPhase(span) === "apply"
        ) {
          expect([...backed]).toEqual(expect.arrayContaining(["axm.json", "axm.lock"]));
          workspace.writeFile(document, foreign);
          injected = true;
        }
        if (injected && span.name === "axm.publish.skill-artifact") published = true;
      };
      observation.hooks.onRead = (file, span) => {
        if (!injected || file !== nodePath.join(workspace.root, document)) return;
        for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at))
          if (at._tag === "Span" && at.name === "SkillManager.materializeInstall") opened = true;
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const candidate = yield* SyncWorkspace.prepare(syncRequest());
              if (candidate._tag === "AlreadyReconciled")
                return expect.fail("Expected a restore plan");
              const result = yield* SyncWorkspace.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              );
              expect(injected).toBe(true);
              expect(opened).toBe(true);
              expect(published).toBe(false);
              expect(result.units).toContainEqual(
                expect.objectContaining({ id: "skill:review", state: "failed" }),
              );
              expect(workspace.readFile(document)).toBe(foreign);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect(
    "Skill placement rereads membership changed by a competing writer during acquisition",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const observation = makeObservation();
      const changed = { owner: "@acme", agents: [], skills: { review: "./vendor/review" } };
      let injected = false;
      let readChanged = false;
      const targets: string[] = [];
      observation.hooks.ended = (span) => {
        if (
          !injected &&
          span.name === "axm.publish.directory-readback" &&
          operationPhase(span) === "apply"
        ) {
          injected = true;
          workspace.writeSettings(changed);
        }
      };
      observation.hooks.onRead = (file, span) => {
        if (!injected || file !== nodePath.join(workspace.root, "axm.json")) return;
        for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at))
          if (at._tag === "Span" && at.name === "SkillManager.materializeInstall")
            readChanged = true;
      };
      observation.hooks.started = (span) => {
        if (span.name === "axm.publish.skill-artifact")
          targets.push(String(span.attributes.get("axm.projection.directory")));
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const candidate = yield* SyncWorkspace.prepare(syncRequest());
              if (candidate._tag === "AlreadyReconciled")
                return expect.fail("Expected a restore plan");
              const result = yield* SyncWorkspace.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              );
              expect(injected).toBe(true);
              expect(readChanged).toBe(true);
              expect(targets).not.toContain(".claude/skills");
              expect(workspace.exists(".claude/skills/review")).toBe(false);
              expect(workspace.readSettings()).toMatchObject(changed);
              expect(result.units).toContainEqual(
                expect.objectContaining({ id: "skill:review", state: "failed" }),
              );
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect.each(["axm.json", "axm.lock", "user settings", "installed manifest"] as const)(
    "a restore verifies a competing %s edit after an unchanged accepted row and retained native link",
    (document) => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const observation = makeObservation();
      let armed = false;
      let injected = false;
      let readForeign = false;
      let closureConfirmed = false;
      let comparison: unknown;
      const lockFile = nodePath.join(workspace.root, "axm.lock");
      const accepted = () => ({
        inode: fs.statSync(lockFile).ino,
        text: fs.readFileSync(lockFile, "utf8"),
      });
      let beforeForeignWrite: ReturnType<typeof accepted> | undefined;
      const foreign = document === "axm.lock" ? "invalid = [" : "{invalid json";
      let file =
        document === "user settings"
          ? nodePath.join(workspace.home, ".axm", "workspace", "axm.json")
          : nodePath.join(workspace.root, document);
      observation.hooks.ended = (span) => {
        if (
          armed &&
          !injected &&
          span.name === "AcceptedResolutionWriter.setAccepted" &&
          operationPhase(span) === "apply"
        ) {
          injected = true;
          comparison = span.attributes.get("axm.accepted-row.comparison");
          beforeForeignWrite = accepted();
          fs.writeFileSync(file, foreign);
        }
      };
      observation.hooks.onRead = (target, span) => {
        if (!injected || target !== file) return;
        for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
          if (at._tag === "Span" && at.name === "axm.verify.transaction") closureConfirmed = true;
          if (
            at._tag === "Span" &&
            at.name === "axm.observation.phase" &&
            at.attributes.get("axm.observation.boundary") === "verification"
          )
            readForeign = true;
        }
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const apply = Effect.gen(function* () {
                const candidate = yield* SyncWorkspace.prepare(syncRequest());
                if (candidate._tag === "AlreadyReconciled")
                  throw new Error("Expected a restore plan");
                return yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
              });
              expect((yield* apply).units).toContainEqual(
                expect.objectContaining({ id: "skill:review", state: "committed" }),
              );
              const link = nodePath.join(workspace.root, ".claude/skills/review");
              const linkIdentity = fs.lstatSync(link).ino;
              const priorRow = accepted();
              const bodyRoot = fs.realpathSync(link);
              const canonical = fs.existsSync(nodePath.join(bodyRoot, "skill.json"))
                ? bodyRoot
                : nodePath.dirname(bodyRoot);
              expect(fs.existsSync(nodePath.join(canonical, "skill.json"))).toBe(true);
              expect(nodePath.relative(workspace.root, canonical).split(nodePath.sep)[0]).toBe(
                "agent_extensions",
              );
              if (document === "installed manifest") file = nodePath.join(canonical, "skill.json");
              fs.rmSync(canonical, { recursive: true });
              armed = true;
              const result = yield* apply;
              expect(injected).toBe(true);
              expect(beforeForeignWrite).toEqual(priorRow);
              expect(comparison).toBe("unchanged");
              expect(closureConfirmed).toBe(true);
              expect(readForeign).toBe(true);
              expect(result.units).toContainEqual(
                expect.objectContaining({ id: "skill:review", state: "failed" }),
              );
              expect(fs.lstatSync(link).ino).toBe(linkIdentity);
              expect(fs.readFileSync(file, "utf8")).toBe(foreign);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  const redirectedSkill = (
    boundary: "placement" | "accepted row",
    replacement: "link" | "directory" | "directory alias" = "link",
  ) => {
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        skills: { review: "./vendor/review" },
      },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });
    const observation = makeObservation();
    const native = nodePath.join(workspace.root, ".claude/skills/review");
    const container = nodePath.dirname(native);
    const originalContainer = nodePath.join(workspace.root, "prior-container");
    const replacementContainer = nodePath.join(workspace.root, "replacement-container");
    if (replacement === "directory alias") {
      fs.mkdirSync(originalContainer);
      fs.mkdirSync(replacementContainer);
      fs.mkdirSync(nodePath.dirname(container), { recursive: true });
      fs.symlinkSync(originalContainer, container, "dir");
    }
    const foreign = nodePath.join(workspace.root, "other-skill");
    fs.mkdirSync(foreign);
    fs.writeFileSync(nodePath.join(foreign, "SKILL.md"), "# Outside\n");
    let armed = false,
      replaced = false,
      before = false,
      verified = false,
      inventory = false;
    observation.hooks.ended = (span) => {
      if (
        armed &&
        !replaced &&
        operationPhase(span) === "apply" &&
        (boundary === "accepted row"
          ? span.name === "AcceptedResolutionWriter.setAccepted"
          : span.name === "axm.publish.skill-artifact" &&
            span.attributes.get("axm.projection.directory") ===
              (replacement === "directory alias" ? "prior-container" : ".claude/skills"))
      ) {
        if (boundary === "accepted row")
          expect(span.attributes.get("axm.accepted-row.comparison")).toBe("unchanged");
        replaced = true;
        if (replacement === "directory alias") {
          fs.unlinkSync(container);
          fs.symlinkSync(replacementContainer, container, "dir");
        } else if (replacement === "directory") {
          fs.renameSync(
            nodePath.join(workspace.root, ".claude"),
            nodePath.join(workspace.root, "prior-claude"),
          );
          fs.mkdirSync(nodePath.dirname(native), { recursive: true });
        } else {
          fs.unlinkSync(native);
        }
        fs.symlinkSync(foreign, native, "dir");
      }
    };
    observation.hooks.onLink = (target, spelling, span) => {
      if (!armed || operationPhase(span) !== "apply") return;
      if (
        target !== native &&
        (replacement !== "directory alias" ||
          (target !== nodePath.join(originalContainer, "review") &&
            target !== nodePath.join(replacementContainer, "review")))
      )
        return;
      for (let at: Tracer.AnySpan | undefined = span; at !== undefined; at = parentOf(at)) {
        if (at._tag !== "Span") continue;
        if (
          at.name ===
            (boundary === "accepted row"
              ? "axm.projection.skill-inventory"
              : "axm.publish.skill-artifact") &&
          !replaced &&
          spelling !== foreign
        )
          before = true;
        if (at.name === "axm.projection.skill-inventory" && replaced && spelling === foreign)
          inventory = true;
        if (at.name === "axm.verify.transaction" && replaced && spelling === foreign)
          verified = true;
      }
    };
    return workspace
      .provide(
        observation.observed(
          Effect.gen(function* () {
            const apply = Effect.gen(function* () {
              const candidate = yield* SyncWorkspace.prepare(syncRequest());
              if (candidate._tag === "AlreadyReconciled")
                throw new Error("Expected a restore plan");
              return yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
            });
            expect((yield* apply).units).toContainEqual(
              expect.objectContaining({ id: "skill:review", state: "committed" }),
            );
            const body = fs.realpathSync(native);
            fs.rmSync(
              fs.existsSync(nodePath.join(body, "skill.json")) ? body : nodePath.dirname(body),
              { recursive: true },
            );
            armed = true;
            const failed = yield* apply;
            expect(failed.units, JSON.stringify(describeOutcome(failed))).toContainEqual(
              expect.objectContaining({ state: "failed" }),
            );
            expect({ before, replaced, verified }).toEqual({
              before: true,
              replaced: true,
              verified: true,
            });
            if (boundary === "placement") expect(inventory).toBe(true);
            expect(fs.readlinkSync(native)).toBe(foreign);
            if (replacement !== "link") {
              const original =
                replacement === "directory alias"
                  ? nodePath.join(originalContainer, "review")
                  : nodePath.join(workspace.root, "prior-claude/skills/review");
              expect(fs.lstatSync(original).isSymbolicLink()).toBe(true);
              expect(fs.readlinkSync(original)).not.toBe(foreign);
            }
            expect(fs.readFileSync(nodePath.join(foreign, "SKILL.md"), "utf8")).toBe("# Outside\n");
          }),
        ),
      )
      .pipe(provideObserved(observation));
  };
  it.effect(
    "a restore independently checks a retained native Skill link redirected after the accepted row comparison",
    () => redirectedSkill("accepted row"),
  );
  it.effect(
    "a restore refuses a native namespace replaced after its package row was confirmed and preserves both directories",
    () => redirectedSkill("accepted row", "directory"),
  );
  it.effect(
    "a restore's ownership inventory reopens a retained native Skill link redirected after placement",
    () => redirectedSkill("placement"),
  );

  it.effect(
    "post-placement inventory regroups a redirected native container and preserves both competing Skill links",
    () => redirectedSkill("placement", "directory alias"),
  );

  it.effect.each(["native output", "lockfile"] as const)(
    "a materializer claims its documents once and retains a competing %s through outer rollback",
    (replaced) => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const lock = "# original lockfile\nversion = 1\n";
      const foreignLock = "# outsider lockfile\nversion = 1\n";
      workspace.writeFile("axm.lock", lock);
      const settings = workspace.readFile("axm.json");
      const observation = makeObservation();
      const admissions: Array<string> = [];
      let materializing = false;
      let injected = false;
      observation.hooks.onRead = (file, span) => {
        if (materializing || operationPhase(span) !== "apply") return;
        const name = nodePath.basename(file);
        if (name !== "axm.json" && name !== "axm.lock") return;
        for (
          let current: Tracer.AnySpan | undefined = span;
          current !== undefined;
          current = parentOf(current)
        ) {
          if (
            current._tag === "Span" &&
            [
              "axm.publish.capture-rollback-preimage",
              "axm.publish.recheck-existing-claim",
            ].includes(current.name)
          ) {
            admissions.push(`${name} ${current.name}`);
          }
        }
      };
      observation.hooks.started = (span) => {
        if (span.name === "SkillManager.materializeInstall" && operationPhase(span) === "apply")
          materializing = true;
      };
      observation.hooks.ended = (span) => {
        if (injected || !materializing || operationPhase(span) !== "apply") return;
        if (replaced === "lockfile" && span.name === "SkillManager.materializeInstall") {
          injected = true;
          workspace.writeFile("axm.lock", foreignLock);
        }
        if (replaced === "native output" && span.name === "SkillManager.isInstalled") {
          injected = true;
          const native = nodePath.join(workspace.root, ".claude/skills/review");
          const source = fs.realpathSync(native);
          fs.rmSync(native);
          fs.cpSync(source, native, { recursive: true });
          fs.appendFileSync(nodePath.join(native, "SKILL.md"), "Foreign native output.\n");
        }
      };
      return workspace
        .provide(
          observation.observed(
            Effect.gen(function* () {
              const candidate = yield* SyncWorkspace.prepare(syncRequest());
              if (candidate._tag === "AlreadyReconciled")
                return expect.fail("Expected a restore plan");
              const result = yield* SyncWorkspace.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              );
              expect(admissions.sort()).toEqual([
                "axm.json axm.publish.capture-rollback-preimage",
                "axm.lock axm.publish.capture-rollback-preimage",
              ]);
              expect(injected).toBe(true);
              expect(result.units).toContainEqual(
                expect.objectContaining({
                  id: "skill:review",
                  state: "failed",
                  disposition: "retained",
                }),
              );
              expect(workspace.readFile("axm.json")).toBe(settings);
              expect(workspace.readFile("axm.lock")).toBe(
                replaced === "lockfile" ? foreignLock : lock,
              );
              if (replaced === "native output")
                expect(workspace.readFile(".claude/skills/review/SKILL.md")).toContain(
                  "Foreign native output.",
                );
              else expect(workspace.exists(".claude/skills/review")).toBe(false);
            }),
          ),
        )
        .pipe(provideObserved(observation));
    },
  );

  it.effect("refuses a required native output replaced after the write", () => {
    const workspace: SyncFixture = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], skills: { review: "./vendor/review" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });
    const observation = makeObservation();
    const native = nodePath.join(workspace.root, ".claude", "skills", "review");
    let replaced = false;
    observation.hooks.ended = (span) => {
      if (replaced || span.name !== "SkillManager.isInstalled") return;
      if (operationPhase(span) !== "apply") return;
      replaced = true;
      const target = fs.realpathSync(native);
      fs.rmSync(native);
      fs.cpSync(target, native, { recursive: true });
      fs.appendFileSync(nodePath.join(native, "SKILL.md"), "Foreign edit.\n");
    };
    return Effect.gen(function* () {
      const result = yield* workspace.provide(
        observation.observed(
          Effect.gen(function* () {
            const candidate = yield* SyncWorkspace.prepare(syncRequest());
            if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a restore plan");
            return yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
          }),
        ),
      );
      const detail = `Required native output does not match desired content after reconciliation: ${native}`;
      expect(describeOutcome(result)).toEqual({
        units: [
          {
            id: "skill:review",
            state: "failed",
            disposition: "retained",
            category: "conflict",
            detail,
          },
        ],
        failure: { category: "conflict", detail: `${detail} (conflict)` },
      });
      expect(workspace.readFile(".claude/skills/review/SKILL.md")).toContain("Foreign edit.");
    }).pipe(provideObserved(observation));
  });

  it.effect(
    "a required native output refuses removal of the canonical package after presence is observed",
    () => {
      const workspace: SyncFixture = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const observation = makeObservation();
      const native = nodePath.join(workspace.root, ".claude", "skills", "review");
      let replaced = false;
      observation.hooks.ended = (span) => {
        if (replaced || span.name !== "SkillManager.isInstalled") return;
        if (operationPhase(span) !== "apply") return;
        replaced = true;
        const target = fs.realpathSync(native);
        const canonical = nodePath.dirname(target);
        fs.renameSync(canonical, canonical + ".displaced");
      };
      return Effect.gen(function* () {
        const result = yield* workspace.provide(
          observation.observed(
            Effect.gen(function* () {
              const candidate = yield* SyncWorkspace.prepare(syncRequest());
              if (candidate._tag === "AlreadyReconciled")
                throw new Error("Expected a restore plan");
              return yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
            }),
          ),
        );
        expect(replaced).toBe(true);
        expect(result.units, JSON.stringify(describeOutcome(result))).toContainEqual(
          expect.objectContaining({ state: "failed" }),
        );
      }).pipe(provideObserved(observation));
    },
  );

  it.effect("reports an unreadable required native file and restores the closure", () => {
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], hooks: { audit: "./vendor/audit" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalHookPackage(workspace.root, { name: "audit" });
    const observation = makeObservation();
    const nativeSettings = nodePath.join(workspace.root, ".claude", "settings.json");
    // Fail every read of the shared hook file from the closure's final
    // evidence read until restoration begins.
    let unreadable: boolean | undefined;
    observation.hooks.started = (span) => {
      if (operationPhase(span) !== "apply") return;
      if (span.name === "Hook.readEvidence" && unreadable === undefined) unreadable = true;
      if (span.name === "axm.rollback.restore") unreadable = false;
    };
    observation.hooks.failRead = (path) => unreadable === true && path === nativeSettings;
    return Effect.gen(function* () {
      const before = workspace.snapshot();
      const result = yield* workspace.provide(
        observation.observed(
          Effect.gen(function* () {
            const candidate = yield* SyncWorkspace.prepare(syncRequest());
            if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a restore plan");
            return yield* SyncWorkspace.previewOrApply(
              candidate,
              applyPlanExecution({
                approval: "preapproved",
                acceptedPolicies: new Set(["accept-execution-changes"]),
                recovery: { command: ["sync"], arguments: [] },
              }),
            );
          }),
        ),
      );
      const detail = "Cannot verify final native output postconditions";
      expect(describeOutcome(result)).toEqual({
        units: [
          {
            id: expect.stringContaining("managed hook projections"),
            state: "failed",
            disposition: "restored",
            category: "conflict",
            detail,
          },
        ],
        failure: { category: "conflict", detail: `${detail} (conflict)` },
      });
      expect(workspace.snapshot()).toEqual(before);
    }).pipe(provideObserved(observation));
  });
});
