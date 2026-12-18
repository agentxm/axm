import { acquisitionRefsForStep, warningText } from "@agentxm/workspace-kernel/operations";
import * as fs from "node:fs";
import * as nodePath from "node:path";
import { zipSync } from "fflate";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { OperationExtractionBudget } from "@agentxm/registry-client";
import { makeFileRegistry, type FileRegistry } from "@agentxm/registry-client/testing";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  deriveOperationOutcome,
  makeOperationLifecycle,
  OperationLifecycle,
  previewPlanExecution,
  type OperationLifecycleService,
  type OperationResult,
} from "@agentxm/workspace-kernel/operations";
import { PlanSources } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import {
  emitLockfileToml,
  LockfileSchema,
  parseLockfileToml,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { writeMinimalPackage } from "../../testing/local-packages.js";
import { makeLifecycleFixture } from "../testing.js";
import {
  applyUpdateAcceptingExecutionChanges,
  configuredUpdateRequest,
  targetedUpdateRequest,
  expectResolved,
} from "./test-helpers.js";
import { UpdateExtensions, type UpdateRequest } from "./update-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/update/settles-current-packs-as-one-unit",
  title: "Update judges a Pack and its members as a unit",
  statement:
    "When a selected Pack and its members retain their accepted identity, constraints, bindings and membership, including MCP connections, update and preview shall report one unchanged resolution with applicable warnings and release-age evidence without acquiring, exposing or inspecting installed outputs. A change to any member, manifest, withdrawal or relevant graph problem shall require planning with the affected owners. When a Registry Pack alone advances and live authorization suffices, planning shall show its intact, exactly matched member packages as unchanged and reuse them without extracting them again. The installed tree and shared output shall reflect the selected archive even when its version is unchanged. Preserve source authority, direct and shared dependencies and independent successes.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.",
  methods: ["example", "decision-table"],
  derivedFrom: [
    "cli/update/settles-current-entries-before-apply",
    "cli/update/no-op-validates-current-observation-under-lock",
    "cli/update/plans-coherent-groups-and-explains-blockers",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const PACK = "@acme/packs/toolkit";
const ACCEPTED = [{ version: "1.0.0", body: "Accepted guidance." }];
const ADVANCED = [...ACCEPTED, { version: "1.1.0", body: "Advanced." }];
const MEMBERS = { "@acme/skills/review": "^1.0.0", "@acme/rules/policy": "^1.0.0" };

/** Add a Registry deprecation to a published extension's index. */
const deprecate = (registry: FileRegistry, path: string) => {
  const file = nodePath.join(registry.root, "extensions", path, "index.json");
  const index: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(
    file,
    JSON.stringify({
      ...(typeof index === "object" ? index : {}),
      deprecation: {
        deprecatedAt: "2026-01-01T00:00:00.000Z",
        reason: "obsolete",
        message: "No longer maintained.",
      },
    }),
  );
};

/** Rewrite one configured source in `axm.json`. */
const declare = (root: string, from: string, to: string) => {
  const file = nodePath.join(root, "axm.json");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(`"${from}"`, `"${to}"`));
};

/** A workspace with the Pack toolkit, which supplies the skill review and the rule policy. */
const installedToolkit = () => {
  const world = makeInstallWorld({
    settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
  });
  fs.mkdirSync(nodePath.join(world.workspace.root, ".git"));
  world.registry.writeSkill("review", ACCEPTED);
  world.registry.writeRule("policy", ACCEPTED);
  world.registry.writePack("toolkit", [{ version: "1.0.0", dependencies: MEMBERS }]);
  return world;
};

const installPack = (source: string) =>
  applyInstallAcceptingExecutionChanges(
    installRequest({ type: "pack", subject: { kind: "source", source } }),
  );

const installSkill = (source: string) =>
  applyInstallAcceptingExecutionChanges(
    installRequest({ type: "skill", subject: { kind: "source", source } }),
  );

const decodeObject = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));

/** Rewrite the settings in `axm.json` with `edit`. */
const editSettings = (
  root: string,
  edit: (settings: Record<string, unknown>) => Record<string, unknown>,
) => {
  const file = nodePath.join(root, "axm.json");
  fs.writeFileSync(
    file,
    JSON.stringify(edit(decodeObject(JSON.parse(fs.readFileSync(file, "utf8"))))),
  );
};

/** Add `entries` to the settings table `table`. */
const configure = (root: string, table: string, entries: Record<string, unknown>) =>
  editSettings(root, (settings) => ({
    ...settings,
    [table]: { ...decodeObject(settings[table] ?? {}), ...entries },
  }));

/** The workspace's lockfile as it stores its accepted rows. */
const storedLockfile = (root: string) =>
  Schema.encodeSync(LockfileSchema)(
    Schema.decodeUnknownSync(LockfileSchema)(
      parseLockfileToml(fs.readFileSync(nodePath.join(root, "axm.lock"), "utf8")).document,
    ),
  );

/**
 * Accept the Pack workbench from a second Registry, as merging a branch that
 * installed it would: workbench supplies the skill review, which the Pack
 * toolkit already supplies, and holds, from the first Registry.
 */
const mergeWorkbenchFromAnotherRegistry = (root: string, registry: FileRegistry) =>
  Effect.gen(function* () {
    const other = yield* Effect.acquireRelease(Effect.sync(makeFileRegistry), (other) =>
      Effect.sync(other.cleanup),
    );
    other.writeSkill("review", [{ version: "1.0.0", body: "Other guidance." }]);
    other.writePack("workbench", [
      { version: "1.0.0", dependencies: { "@acme/skills/review": "^1.0.0" } },
    ]);
    const sources = [registry.source, { name: "other", type: "registry", location: other.url }];
    const branch = yield* Effect.acquireRelease(
      Effect.sync(() => makeInstallWorld({ registry, settings: { sources } })),
      (branch) => Effect.sync(branch.cleanup),
    );
    yield* branch.workspace.provide(installPack("other:@acme/packs/workbench"));

    const ours = storedLockfile(root);
    const theirs = storedLockfile(branch.workspace.root);
    const workbench = theirs.packs?.["workbench"];
    fs.writeFileSync(
      nodePath.join(root, "axm.lock"),
      emitLockfileToml({
        ...ours,
        package: [
          ...(ours.package ?? []),
          ...(theirs.package ?? []).filter((entry) => entry.id === workbench?.package),
        ],
        packs: { ...ours.packs, ...theirs.packs },
      }),
    );
    const branchSettings = decodeObject(
      JSON.parse(fs.readFileSync(nodePath.join(branch.workspace.root, "axm.json"), "utf8")),
    );
    editSettings(root, (settings) => ({ ...settings, sources }));
    configure(root, "packs", decodeObject(branchSettings["packs"]));
    fs.cpSync(
      nodePath.join(branch.workspace.root, "agent_extensions"),
      nodePath.join(root, "agent_extensions"),
      { recursive: true, force: false },
    );
  });

/** Run `effect` while recording the name of every ref the plan acquires. */
const recordingAcquisitions = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const sources = yield* PlanSources;
    const acquired: Array<string> = [];
    const value = yield* effect.pipe(
      Effect.provideService(PlanSources, {
        ...sources,
        acquire: (ref) =>
          Effect.suspend(() => {
            acquired.push(extensionRefName(ref));
            return sources.acquire(ref);
          }),
      }),
    );
    return { value, acquired };
  });

const steps = (candidate: Effect.Success<ReturnType<typeof UpdateExtensions.prepare>>) =>
  candidate.outcome === "planned" ? candidate.execution.plan.jobs.flatMap((job) => job.steps) : [];

/** What an operation reports for each unit, comparable across planning paths. */
const reported = (operationResult: OperationResult) =>
  operationResult.units.map((unit) => ({
    id: unit.id,
    state: unit.state,
    change: unit.artifact?.change,
    blocking: unit.blocking?.detail,
    error: unit.error?.detail,
  }));

/** Preview an update, or the refusal that stops it, . */
const preview = (request: UpdateRequest = configuredUpdateRequest({})) =>
  Effect.gen(function* () {
    const candidate = yield* UpdateExtensions.prepare(request);
    if (candidate.outcome === "nothing-configured") return { candidate, units: [] };
    const { operationResult } = yield* UpdateExtensions.previewOrApply(
      candidate,
      previewPlanExecution,
    );
    return { candidate, units: reported(operationResult) };
  }).pipe(
    Effect.mapError((error): unknown =>
      typeof error === "object" && error !== null && "detail" in error
        ? Reflect.get(error, "detail")
        : error,
    ),
    Effect.result,
  );

/** What a preview reports, whichever way it ended. */
const outcome = (previewed: Effect.Success<ReturnType<typeof preview>>) =>
  previewed._tag === "Success" ? previewed.success.units : previewed.failure;

/** Apply an update , recording what it acquires. */
const apply = (request: UpdateRequest = configuredUpdateRequest({})) =>
  recordingAcquisitions(
    Effect.gen(function* () {
      const candidate = yield* UpdateExtensions.prepare(request);
      if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
      return {
        steps: steps(candidate),
        operationResult: (yield* UpdateExtensions.previewOrApply(
          candidate,
          preapprovedPlanExecution,
        )).operationResult,
      };
    }),
  ).pipe(Effect.map(({ value, acquired }) => ({ ...value, acquired })));

it.effect.each([
  { sweep: "root", request: configuredUpdateRequest({}) },
  { sweep: "Packs", request: configuredUpdateRequest({ type: "pack" }) },
  { sweep: "targeted", request: targetedUpdateRequest({ source: PACK }) },
])(
  "reports a current Pack and its members as one already current unit, with their warnings, in a $sweep sweep",
  ({ request }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          deprecate(registry, "@acme/packs/toolkit");
          deprecate(registry, "@acme/skills/review");

          const before = workspace.snapshot();
          const previewed = yield* UpdateExtensions.prepare(request);
          if (previewed.outcome !== "planned") throw new Error(previewed.outcome);
          const forecast = (yield* UpdateExtensions.previewOrApply(previewed, previewPlanExecution))
            .operationResult;
          expect(workspace.snapshot()).toEqual(before);
          const [step, ...others] = steps(previewed);
          expect(others).toEqual([]);
          expect({
            label: step?.label,
            subjects: step?.subjects,
            selectionOnly: step?.selectionOnly,
            members: step?.artifact?.members?.map((member) => member.id),
            acquisitionRefs: step === undefined ? [] : acquisitionRefsForStep(step),
            exposureRefs: step?.exposureRefs ?? [],
          }).toEqual({
            label: PACK,
            subjects: [{ type: "pack", name: "toolkit" }],
            selectionOnly: true,
            members: ["pack:@acme/toolkit", "skill:review", "rule:policy"],
            acquisitionRefs: [],
            exposureRefs: [],
          });
          // The warnings the Pack and its members carry stay on the one unit.
          const warning =
            step?.readiness === "warn" ? step.warnings.map(warningText).join("; ") : "";
          expect(warning).toContain(`${PACK} is deprecated`);
          expect(warning).toContain("@acme/skills/review is deprecated");
          expect(forecast.units.map((unit) => [unit.id, unit.artifact?.change])).toEqual([
            [PACK, "unchanged"],
          ]);

          const { operationResult: applied, acquired } = yield* apply(request);
          expect(deriveOperationOutcome(applied)).toBe("no-op");
          expect(applied.units.map((unit) => [unit.id, unit.state])).toEqual([[PACK, "unchanged"]]);
          expect(applied.units[0]?.agentOutputStatuses).toBeUndefined();
          expect(applied.units[0]?.artifact?.nativeLocations).toBeUndefined();
          expect(
            applied.units[0]?.artifact?.members?.map((member) => [member.id, member.changed]),
          ).toEqual([
            ["pack:@acme/toolkit", false],
            ["skill:review", false],
            ["rule:policy", false],
          ]);
          expect(acquired).toEqual([]);
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

const advanceToolkit = (registry: FileRegistry, dependencies = MEMBERS) =>
  registry.writePack("toolkit", [
    { version: "1.0.0", dependencies },
    { version: "1.1.0", dependencies },
  ]);

it.effect(
  "advances only the Pack without extracting accepted Rule and Knowledge contributors",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          const dependencies = { ...MEMBERS, "@acme/knowledge/policy": "^1.0.0" };
          registry.writeKnowledge("policy", ACCEPTED);
          registry.writePack("toolkit", [{ version: "1.0.0", dependencies }]);
          yield* installPack(PACK);
          advanceToolkit(registry, dependencies);
          const request = targetedUpdateRequest({ source: PACK });
          const members = () =>
            storedLockfile(workspace.root).package?.filter(
              (entry) => !entry.id.endsWith("/packs/toolkit"),
            );
          const before = members();
          const prior = workspace.readFile("AGENTS.md");
          let extractions = 0;
          const count = Effect.provideService(OperationExtractionBudget, {
            withExtraction: (run) =>
              Effect.sync(() => {
                extractions += 1;
              }).pipe(Effect.andThen(run)),
          });
          const forecast = yield* preview(request).pipe(count);
          if (forecast._tag === "Failure") throw new Error(String(forecast.failure));
          const proposed = steps(forecast.success.candidate)[0]?.artifact?.members;
          expect(proposed?.filter((member) => member.changed).map((member) => member.id)).toEqual([
            "pack:@acme/toolkit",
          ]);
          expect(proposed?.filter((member) => !member.changed).map((member) => member.id)).toEqual(
            expect.arrayContaining(["skill:review", "rule:policy", "knowledge:policy"]),
          );
          const previewExtractions = extractions;
          const { operationResult, acquired } = yield* apply(request).pipe(count);
          expect(deriveOperationOutcome(operationResult)).toBe("applied");
          expect(acquired).toEqual(["toolkit"]);
          const after = storedLockfile(workspace.root);
          expect(
            after.package?.find((entry) => entry.id === after.packs?.["toolkit"]?.package),
          ).toMatchObject({ version: "1.1.0" });
          expect(members()).toEqual(before);
          expect(workspace.readFile("AGENTS.md")).toEqual(prior);
          expect([previewExtractions, extractions - previewExtractions]).toEqual([0, 1]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "keeps the new archive, installed Rule and native output together on a same-version change",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          const policy = () =>
            storedLockfile(workspace.root).package?.find((entry) =>
              entry.id.endsWith("/rules/policy"),
            );
          const before = policy();
          registry.writeRule("policy", [{ version: "1.0.0", body: "Rewritten guidance." }]);
          advanceToolkit(registry);
          const { operationResult, acquired } = yield* apply(
            targetedUpdateRequest({ source: PACK }),
          );
          expect(deriveOperationOutcome(operationResult)).toBe("applied");
          expect(acquired).toEqual(["toolkit", "policy"]);
          const after = policy();
          if (!before || !after || !("archive" in before) || !("archive" in after))
            throw new Error("Missing Registry policy");
          expect(after.archive).not.toBe(before.archive);
          expect(after.tree).not.toBe(before.tree);
          const rule = Object.keys(workspace.snapshot()).find((path) => path.endsWith("RULE.md"));
          if (!rule) throw new Error("Missing installed Rule");
          expect(workspace.readFile(rule)).toContain("Rewritten guidance.");
          expect(workspace.readFile("AGENTS.md")).toContain("Rewritten guidance.");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "refuses a Pack advance when its retained Rule loses Registry access",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          advanceToolkit(registry);
          const archive = registry
            .storedFiles()
            .find((file) => file.includes("/rules/policy/") && file.endsWith(".zip"));
          if (!archive) throw new Error("Missing retained Rule archive");
          fs.rmSync(nodePath.join(registry.root, archive));
          const before = workspace.snapshot();
          expect(outcome(yield* preview(targetedUpdateRequest({ source: PACK })))).toEqual(
            "Accepted local Registry archive is unavailable.",
          );
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

/** Conditions in which the Pack is not current, and how applying the update reports it. */
const NOT_CURRENT: ReadonlyArray<{
  readonly condition: string;
  readonly change: (root: string, registry: FileRegistry) => void;
  /** The Pack unit's state once applied and the refs applying it acquires. */
  readonly applied: { readonly state: string; readonly acquired: ReadonlyArray<string> };
}> = [
  {
    condition: "a member advanced",
    change: (_root, registry) => registry.writeSkill("review", ADVANCED),
    applied: { state: "committed", acquired: ["review"] },
  },
  {
    condition: "the Pack manifest changed",
    change: (_root, registry) => {
      registry.writeSkill("extra", ACCEPTED);
      registry.writePack("toolkit", [
        { version: "1.0.0", dependencies: MEMBERS },
        { version: "1.1.0", dependencies: { ...MEMBERS, "@acme/skills/extra": "^1.0.0" } },
      ]);
    },
    applied: { state: "committed", acquired: ["toolkit", "extra"] },
  },
  {
    condition: "the Pack's declared range no longer admits its accepted release",
    change: (root, registry) => {
      registry.writePack("toolkit", [
        { version: "1.0.0", dependencies: MEMBERS },
        { version: "2.0.0", dependencies: MEMBERS },
      ]);
      declare(root, `test:${PACK}`, `test:${PACK}@^2.0.0`);
    },
    applied: { state: "committed", acquired: ["toolkit", "review", "policy"] },
  },
];

it.effect.each(NOT_CURRENT)(
  "plans the affected Pack when $condition",
  ({ change, applied }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          change(workspace.root, registry);

          const settling = yield* preview();
          expect(settling._tag).toBe("Success");
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.selectionOnly)).toEqual(
              [],
            );

          const { operationResult, acquired } = yield* apply();
          expect(operationResult.units.map((unit) => [unit.id, unit.state])).toEqual([
            [PACK, applied.state],
          ]);
          expect([...acquired].sort()).toEqual([...applied.acquired].sort());
          expect(workspace.exists(".claude/skills/review/SKILL.md")).toBe(true);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

/**
 * Problems of the desired graph the Pack's selection proposes, made while the
 * Pack's content and native output stay current, and whether the Pack is
 * still reported current with each. Only the collision across Registries is
 * decided by the graph check alone; the other rows pin the reported outcome,
 * since in them the Pack is already not current for another reason, or the
 * problem does not concern it.
 */
const GRAPH_PROBLEMS: ReadonlyArray<{
  readonly problem: string;
  readonly make: (
    root: string,
    registry: FileRegistry,
  ) => Effect.Effect<void, unknown, Scope.Scope | NodeServices.NodeServices>;
  readonly current: boolean;
}> = [
  {
    problem: "another accepted Pack supplies its member from a different Registry",
    make: mergeWorkbenchFromAnotherRegistry,
    current: false,
  },
  {
    problem:
      "another configured Pack constrains its member to a range its release does not satisfy",
    make: (root, registry) =>
      Effect.sync(() => {
        registry.writeSkill("review", [...ACCEPTED, { version: "2.0.0", body: "Two." }]);
        registry.writePack("rival", [
          { version: "1.0.0", dependencies: { "@acme/skills/review": "^2.0.0" } },
        ]);
        configure(root, "packs", { rival: { source: "test:@acme/packs/rival" } });
      }),
    current: false,
  },
  {
    problem: "the workspace authors its member while the workspace names no owner",
    make: (root) =>
      Effect.sync(() => {
        writeMinimalPackage(nodePath.join(root, "skills", "review"), "skill", { name: "review" });
        configure(root, "skills", { review: { source: "workspace" } });
        editSettings(root, ({ owner: _owner, ...settings }) => settings);
      }),
    current: false,
  },
  {
    problem: "the settings configure a member no Pack supplies",
    make: (root) => Effect.sync(() => configure(root, "skills", { absent: { enabled: false } })),
    current: true,
  },
];

it.effect.each(GRAPH_PROBLEMS)(
  "considers affected graph problems when $problem",
  ({ make, current }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return Effect.gen(function* () {
      yield* workspace.provide(installPack(PACK));
      yield* make(workspace.root, registry);
      const before = workspace.snapshot();

      // Provided again, so the services read the settings as changed.
      const settling = yield* workspace.provide(apply());
      expect(settling.steps.some((step) => step.label === PACK && step.selectionOnly)).toBe(
        current,
      );
      expect(workspace.snapshot()).toEqual(before);
    }).pipe(
      Effect.scoped,
      Effect.provide(NodeServices.layer),
      Effect.ensuring(Effect.sync(cleanup)),
    );
  },
  120_000,
);

/**
 * Conditions in which the Pack is current although something about it
 * changed, which the Pack planner applies without changing anything either.
 */
const CURRENT: ReadonlyArray<{
  readonly condition: string;
  readonly change: (root: string, registry: FileRegistry) => Effect.Effect<void>;
}> = [
  {
    condition: "a native member output is missing",
    change: (root) =>
      Effect.sync(() =>
        fs.rmSync(nodePath.join(root, ".claude/skills/review"), { recursive: true }),
      ),
  },
  {
    condition: "a managed region of .gitignore is malformed",
    change: (root) =>
      Effect.sync(() =>
        fs.writeFileSync(
          nodePath.join(root, ".gitignore"),
          "dist/\n# axm:instruction-aliases\n/CLAUDE.md\n",
        ),
      ),
  },
  {
    condition: "its declared range changed but admits its accepted release",
    change: (root) => Effect.sync(() => declare(root, `test:${PACK}`, `test:${PACK}@~1.0.0`)),
  },
  {
    condition: "a member's newer release is held back by the minimum release age",
    change: (_root, registry) =>
      Effect.gen(function* () {
        const published = DateTime.formatIso(yield* DateTime.now);
        registry.writeSkill("review", [
          ...ACCEPTED,
          { version: "1.1.0", body: "Fresh.", published },
        ]);
      }),
  },
];

it.effect.each(CURRENT)(
  "reports an unchanged resolution when $condition",
  ({ change }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          yield* change(workspace.root, registry);
          const before = workspace.snapshot();

          const settled = yield* apply();
          expect(
            settled.steps.map((step) => [step.label, step.selectionOnly !== undefined]),
          ).toEqual([[PACK, true]]);
          expect(settled.acquired).toEqual([]);
          expect(settled.operationResult.units.map((unit) => [unit.id, unit.state])).toEqual([
            [PACK, "unchanged"],
          ]);
          expect(settled.operationResult.releaseAge).toBeDefined();
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "avoids planning unchanged MCP members and plans their actual advances",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    registry.writeMcp("context", [{ version: "1.0.0" }]);
    registry.writePack("toolkit", [
      { version: "1.0.0", dependencies: { ...MEMBERS, "@acme/mcps/context": "^1.0.0" } },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);

          const unchanged = yield* apply();
          expect(unchanged.steps.map((step) => step.selectionOnly)).toEqual([true]);
          expect(unchanged.acquired).toEqual([]);
          expect(
            unchanged.operationResult.units[0]?.artifact?.members?.map((member) => member.id),
          ).toContain("mcp-server:context");
          registry.writeMcp("context", [{ version: "1.0.0" }, { version: "1.1.0" }]);
          const advance = yield* apply();
          expect(advance.steps.map((step) => step.selectionOnly)).toEqual([undefined]);
          expect(advance.acquired).toEqual([]);
          expect(advance.operationResult.blocking?.class).toBe("override-required");
          const approved = yield* recordingAcquisitions(
            applyUpdateAcceptingExecutionChanges(configuredUpdateRequest({})),
          );
          expect(approved.acquired).toEqual(["context"]);
          expect(expectResolved(approved.value).units[0]?.state).toBe("committed");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "recognizes an unchanged Pack from an HTTP archive",
  () =>
    Effect.gen(function* () {
      const url = "https://packages.example.test/collection.zip";
      const text = (value: unknown) =>
        new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));
      const archive = zipSync({
        "packs/research/pack.json": text({
          type: "pack",
          owner: "@acme",
          name: "research",
          version: "1.0.0",
          dependencies: { "@acme/knowledge/handbook": "*" },
        }),
        "knowledge/handbook/knowledge.json": text({
          type: "knowledge",
          owner: "@acme",
          name: "handbook",
          version: "1.0.0",
          format: { name: "okf", version: "0.2" },
          bundleRoot: "src",
        }),
        "knowledge/handbook/src/index.md": text("---\nokf_version: '0.2'\n---\n# Handbook\n"),
      });
      const client = HttpClient.make((request) =>
        Effect.succeed(HttpClientResponse.fromWeb(request, new Response(archive))),
      );
      const workspace = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeLifecycleFixture({
            sources: "live",
            settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
            httpClient: Layer.succeed(HttpClient.HttpClient, client),
          }),
        ),
        (workspace) => Effect.sync(workspace.cleanup),
      );
      yield* workspace.provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: url },
              names: ["research"],
            }),
          );

          const unchanged = yield* apply();
          expect(unchanged.steps.map((step) => step.selectionOnly)).toEqual([true]);
          expect(unchanged.acquired).toEqual([]);
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

it.effect(
  "reports Packs that share a member current each in its own unit, and plans them as one unit when the member advances",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    registry.writePack("reviewing", [
      { version: "1.0.0", dependencies: { "@acme/skills/review": "^1.0.0" } },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          yield* installPack("@acme/packs/reviewing");

          // Nothing is written for current Packs, so each is its own unit
          // rather than the one closure the Pack planner writes them in.
          const settled = yield* apply();
          expect(settled.operationResult.units.map((unit) => [unit.id, unit.state])).toEqual([
            [PACK, "unchanged"],
            ["@acme/packs/reviewing", "unchanged"],
          ]);

          registry.writeSkill("review", ADVANCED);
          const settling = yield* preview();
          expect(settling._tag).toBe("Success");
          expect(outcome(settling)).toEqual([
            expect.objectContaining({ id: `${PACK}, @acme/packs/reviewing` }),
          ]);
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.selectionOnly)).toEqual(
              [],
            );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

/**
 * New manifests of the Pack reviewing, which shares the skill review with the
 * Pack toolkit, and the units applying the update reports.
 */
const PARTNER_MANIFESTS: ReadonlyArray<{
  readonly change: string;
  readonly dependencies: Readonly<Record<string, string>>;
  readonly applied: ReadonlyArray<readonly [string, string]>;
}> = [
  {
    change: "adds a member",
    dependencies: { "@acme/skills/review": "^1.0.0", "@acme/rules/other": "^1.0.0" },
    applied: [[`${PACK}, @acme/packs/reviewing`, "committed"]],
  },
  {
    // Only the accepted graph still connects the two Packs.
    change: "drops the shared member",
    dependencies: { "@acme/rules/other": "^1.0.0" },
    applied: [
      [PACK, "unchanged"],
      ["@acme/packs/reviewing", "committed"],
    ],
  },
];

it.effect.each(PARTNER_MANIFESTS)(
  "follows old and new shared membership when one Pack $change",
  ({ dependencies, applied }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    registry.writePack("reviewing", [
      { version: "1.0.0", dependencies: { "@acme/skills/review": "^1.0.0" } },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          yield* installPack("@acme/packs/reviewing");
          registry.writeRule("other", ACCEPTED);
          registry.writePack("reviewing", [
            { version: "1.0.0", dependencies: { "@acme/skills/review": "^1.0.0" } },
            { version: "1.1.0", dependencies },
          ]);

          const settling = yield* preview();
          expect(settling._tag).toBe("Success");
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.selectionOnly)).toEqual(
              [],
            );

          const { operationResult } = yield* apply();
          expect(operationResult.units.map((unit) => [unit.id, unit.state])).toEqual(applied);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "reports a member the workspace also declares in its own unit while the Pack is current, and plans it with the Pack otherwise",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installSkill("@acme/skills/review");
          yield* installPack(PACK);

          // Nothing is written for a current Pack, so the member keeps its
          // own unit rather than the closure the Pack planner writes it in.
          const settled = yield* apply();
          expect(settled.operationResult.units.map((unit) => [unit.id, unit.state])).toEqual([
            ["skill:review", "unchanged"],
            [PACK, "unchanged"],
          ]);

          // Another member advances: the Pack is planned, and so is the
          // member the workspace declares, in the one closure.
          registry.writeRule("policy", ADVANCED);
          const settling = yield* preview();
          expect(settling._tag).toBe("Success");
          expect(outcome(settling)).toEqual([
            expect.objectContaining({ id: `skills/review, ${PACK}` }),
          ]);
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.selectionOnly)).toEqual(
              [],
            );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect.each([true, false])(
  "refuses a Pack whose workspace source authority changed before it applies (settled: %s)",
  (unchanged) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          if (!unchanged) registry.writeSkill("review", ADVANCED);
          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          expect(steps(candidate).map((step) => step.selectionOnly !== undefined)).toEqual([
            unchanged,
          ]);
          const lifecycle = yield* makeOperationLifecycle({
            name: "Update extensions",
            mode: "apply",
          });
          // Once the candidate was validated, the workspace starts authoring
          // the Pack's skill, so only the authority check under the lock sees it.
          const authoringWhenApplyStarts: OperationLifecycleService = {
            ...lifecycle,
            publish: (make) => {
              const event = make(0, 0);
              if (event._tag === "PhaseStarted" && event.phase === "apply") {
                writeMinimalPackage(nodePath.join(workspace.root, "skills", "review"), "skill", {
                  name: "review",
                });
                const file = nodePath.join(workspace.root, "axm.json");
                const settings: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
                fs.writeFileSync(
                  file,
                  JSON.stringify({
                    ...(typeof settings === "object" ? settings : {}),
                    skills: { review: { source: "workspace" } },
                  }),
                );
              }
              return lifecycle.publish(make);
            },
          };
          const { operationResult } = yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          ).pipe(Effect.provideService(OperationLifecycle, authoringWhenApplyStarts));

          expect(operationResult.units).toMatchObject([
            {
              id: PACK,
              state: "failed",
              error: {
                category: "conflict",
                detail: "Workspace source authority changed before the pack transition applied",
              },
            },
          ]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect("advances a local Pack companion without a version or manifest change", () => {
  const { workspace, cleanup } = makeInstallWorld();
  const source = writeMinimalPackage(
    nodePath.join(workspace.root, "vendor", "toolkit"),
    "pack",
    { name: "toolkit" },
    { "notes.md": "Initial notes." },
  );
  return workspace
    .provide(
      Effect.gen(function* () {
        yield* applyInstallAcceptingExecutionChanges(
          installRequest({ type: "pack", subject: { kind: "source", source } }),
        );
        const companion = "agent_extensions/_local/project/vendor/toolkit/notes.md";
        expect(workspace.readFile(companion)).toBe("Initial notes.");
        const request = configuredUpdateRequest({ type: "pack" });
        const unchanged = yield* apply(request);
        expect(unchanged.steps.map((step) => step.selectionOnly)).toEqual([true]);
        fs.writeFileSync(nodePath.join(source, "notes.md"), "Revised notes.");
        const advanced = yield* apply(request);
        expect(advanced.steps.map((step) => step.selectionOnly)).toEqual([undefined]);
        expect(workspace.readFile(companion)).toBe("Revised notes.");
        expect(deriveOperationOutcome(advanced.operationResult)).toBe("applied");
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});
