import { warningText } from "@agentxm/workspace-kernel/operations";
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
import { makeFileRegistry, type FileRegistry } from "@agentxm/registry-client/testing";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  deriveOperationOutcome,
  makeOperationLifecycle,
  OperationLifecycle,
  previewPlanExecution,
  type OperationLifecycleService,
  type OperationResolution,
} from "@agentxm/workspace-kernel/operations";
import { isExecutionCandidateFresh, PlanSources } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import {
  ConfiguredAgentOutcomesProvider,
  emitLockfileToml,
  LockfileSchema,
  parseLockfileToml,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { writeMinimalPackage } from "../../testing/local-packages.js";
import { makeLifecycleFixture } from "../testing.js";
import { SettlesCurrentPacks } from "./configured.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions, type UpdateRequest } from "./update-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/update/settles-current-packs-as-one-unit",
  title: "Update reports a current Pack as one already current unit without planning work for it",
  statement:
    "When a configured update, the root sweep or a sweep of Packs, selects a Pack that it and each of its members resolve from a Registry to their accepted resolutions, that has no MCP connection member, whose members' canonical content and native output are current, and from which no accepted member would be withdrawn, it shall report the Pack and its members as one already current unit, with any warning and release-age evidence the Pack or a member carries, without acquiring, exposing or writing anything for them. A Pack that comes or has a member from any other source, a Pack with an MCP connection member, and a Pack whose member advanced, whose member's native output drifted, whose manifest changed, whose member install planning refuses although its content is current, or whose proposed desired graph carries a problem the Pack transition would hold against it or a member, shall be planned and reported as it is when no Pack is reported current; a Pack whose workspace source authority changed before it applies shall be refused with the same refusal. Selected Packs that share a member, and a Pack and an entry the workspace also declares that is one of its members, shall be reported current together, each in its own unit, or planned together as they are when no Pack is reported current. When the canonical content or native output of a Pack or member reported current changes after the update observed it, the update shall refuse the candidate as stale.",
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
  limitations: [
    {
      limitation:
        "A Pack with an MCP connection member is planned through the Pack planner even when it is current, because MCP connections have no settled predicate; the evidence shows only that such a Pack is reported as it is when no Pack is reported current.",
      retirementCondition:
        "MCP connections gain a settled predicate and a current Pack with an MCP connection member is reported current.",
    },
    {
      limitation:
        "No example reaches a current Pack whose update group is planned after all because an entry the workspace also declares that is one of its members is planned on its own: that entry and the Pack's member are judged by the same observation and the same settings, so both are current or neither is. The comparison in settled-pack-unit.test.ts changes the observation to force full planning and checks the order and release-age records. An induced planner refusal there rejects both shared Packs and leaves the declared entry's own step in place. Neither intervention demonstrates a naturally reachable late refusal.",
      retirementCondition:
        "A workspace state plans an entry the workspace declares that is a member of a current Pack while the Pack's member is current, and an example shows the Pack planned with it, or refused with that entry preserved.",
    },
    {
      limitation:
        "Member-level reports are not shown for Pack members: a changed publisher, a yanked or archived release, a disabled member, a changed agent set, unreadable agent settings, an unrecorded instruction file, or a Subagent no configured runtime can take. Whether a member is current in each of those states is decided by the settled predicate standalone entries share, which cli/update/settles-current-entries-before-apply and workspace/reconciliation/settled-installs-agree-with-install-preflight show.",
      retirementCondition:
        "A Pack member is judged current by anything other than the settled predicate standalone entries share.",
    },
    {
      limitation:
        "No example reaches a current Pack whose accepted row lists a member its selected graph no longer names: the members come from the Pack's manifest, so such a member needs a changed Pack release or canonical manifest, and either one makes the Pack not current first.",
      retirementCondition:
        "A workspace state can make the accepted Pack row list a member the selected graph omits while the Pack release and canonical manifest are current, and an example shows that Pack planned.",
    },
  ],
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
const reported = (resolution: OperationResolution) =>
  resolution.units.map((unit) => ({
    id: unit.id,
    state: unit.state,
    change: unit.artifact?.change,
    blocking: unit.blocking?.detail,
    error: unit.error?.detail,
  }));

/** Preview an update, or the refusal that stops it, with or without settling Packs. */
const preview = (settlesPacks: boolean, request: UpdateRequest = configuredUpdateRequest({})) =>
  Effect.gen(function* () {
    const candidate = yield* UpdateExtensions.prepare(request);
    if (candidate.outcome === "nothing-configured") return { candidate, units: [] };
    const { resolution } = yield* UpdateExtensions.previewOrApply(candidate, previewPlanExecution);
    return { candidate, units: reported(resolution) };
  }).pipe(
    Effect.provideService(SettlesCurrentPacks, settlesPacks),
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

/** Apply an update with or without settling Packs, recording what it acquires. */
const apply = (settlesPacks: boolean, request: UpdateRequest = configuredUpdateRequest({})) =>
  recordingAcquisitions(
    Effect.gen(function* () {
      const candidate = yield* UpdateExtensions.prepare(request);
      if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
      return {
        steps: steps(candidate),
        resolution: (yield* UpdateExtensions.previewOrApply(candidate, preapprovedPlanExecution))
          .resolution,
      };
    }),
  ).pipe(
    Effect.map(({ value, acquired }) => ({ ...value, acquired })),
    Effect.provideService(SettlesCurrentPacks, settlesPacks),
  );

it.effect.each([
  { sweep: "root", request: configuredUpdateRequest({}) },
  { sweep: "Packs", request: configuredUpdateRequest({ type: "pack" }) },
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
            .resolution;
          expect(workspace.snapshot()).toEqual(before);
          const [step, ...others] = steps(previewed);
          expect(others).toEqual([]);
          expect({
            label: step?.label,
            subjects: step?.subjects,
            settled: step?.settled,
            members: step?.artifact?.members?.map((member) => member.id),
            acquisitionRefs: step?.acquisitionRefs ?? [],
            exposureRefs: step?.exposureRefs ?? [],
          }).toEqual({
            label: PACK,
            subjects: [{ type: "pack", name: "toolkit" }],
            settled: true,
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

          const planned = yield* apply(false, request);
          const { resolution: applied, acquired } = yield* apply(true, request);
          expect(deriveOperationOutcome(applied)).toBe("no-op");
          expect(applied.units.map((unit) => [unit.id, unit.state])).toEqual([[PACK, "unchanged"]]);
          // The unit reports the agent outcomes the Pack planner's unit reports.
          expect(applied.units.map((unit) => unit.agentOutcomes)).toEqual(
            planned.resolution.units.map((unit) => unit.agentOutcomes),
          );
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

/** The outcome a Pack reports for an agent: its members own their projections. */
const containerOwned = (name: string) => ({
  extensionType: "pack",
  name,
  agentId: "claude-code",
  outcome: "not-applicable",
  reasonCode: "container-owned",
});

it.effect.each([{ packs: ["alpha"] }, { packs: ["alpha", "beta"] }])(
  "reports the Pack's own agent outcome on each current Pack of $packs, each with only a Skill member, in a sweep of Packs",
  ({ packs }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    for (const name of packs) {
      registry.writeSkill(`${name}-skill`, ACCEPTED);
      registry.writePack(name, [
        { version: "1.0.0", dependencies: { [`@acme/skills/${name}-skill`]: "^1.0.0" } },
      ]);
    }
    const request = configuredUpdateRequest({ type: "pack" });
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const name of packs) yield* installPack(`@acme/packs/${name}`);

          const planned = yield* apply(false, request);
          const settled = yield* apply(true, request);
          expect(settled.steps.map((step) => step.settled !== undefined)).toEqual(
            packs.map(() => true),
          );
          expect(settled.resolution.units.map((unit) => [unit.id, unit.agentOutcomes])).toEqual(
            packs.map((name) => [
              `@acme/packs/${name}`,
              [expect.objectContaining(containerOwned(name))],
            ]),
          );
          expect(settled.resolution.units.map((unit) => unit.agentOutcomes)).toEqual(
            planned.resolution.units.map((unit) => unit.agentOutcomes),
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "reports the Pack's own agent outcome on a current Pack with a Subagent member in a sweep of Packs, where the Pack planner reports none",
  () => {
    const { workspace, registry, cleanup } = installedToolkit();
    registry.writeSubagent("reviewer", ACCEPTED);
    registry.writePack("crew", [
      { version: "1.0.0", dependencies: { "@acme/subagents/reviewer": "^1.0.0" } },
    ]);
    const request = configuredUpdateRequest({ type: "pack" });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack("@acme/packs/crew");

          // The Pack planner's step takes its Subagent member's outcomes as
          // its own; the readback of a sweep of Packs holds none for them.
          const planned = yield* apply(false, request);
          const settled = yield* apply(true, request);
          expect(planned.resolution.units.map((unit) => [unit.id, unit.agentOutcomes])).toEqual([
            ["@acme/packs/crew", []],
          ]);
          expect(settled.resolution.units.map((unit) => [unit.id, unit.agentOutcomes])).toEqual([
            ["@acme/packs/crew", [expect.objectContaining(containerOwned("crew"))]],
          ]);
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
  readonly applied?: { readonly state: string; readonly acquired: ReadonlyArray<string> };
}> = [
  {
    condition: "a member advanced",
    change: (_root, registry) => registry.writeSkill("review", ADVANCED),
    applied: { state: "committed", acquired: ["review"] },
  },
  {
    condition: "a member's native output drifted",
    change: (root) => fs.rmSync(nodePath.join(root, ".claude/skills/review"), { recursive: true }),
    applied: { state: "committed", acquired: [] },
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
  {
    condition: "a managed region of .gitignore is malformed",
    change: (root) =>
      // An opening fence without its closing fence refuses the Rule planner.
      fs.writeFileSync(
        nodePath.join(root, ".gitignore"),
        "dist/\n# axm:instruction-aliases\n/CLAUDE.md\n",
      ),
  },
];

it.effect.each(NOT_CURRENT)(
  "plans the Pack as it does when no Pack is reported current when $condition",
  ({ change, applied }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          change(workspace.root, registry);

          const settling = yield* preview(true);
          const planning = yield* preview(false);
          expect(outcome(settling)).toEqual(outcome(planning));
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.settled)).toEqual([]);
          if (applied === undefined) return;

          const { resolution, acquired } = yield* apply(true);
          expect(resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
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
  "reports the Pack as it does when no Pack is reported current when $problem",
  ({ make, current }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return Effect.gen(function* () {
      yield* workspace.provide(installPack(PACK));
      yield* make(workspace.root, registry);
      const before = workspace.snapshot();

      // Provided again, so the services read the settings as changed.
      const { settling, planning } = yield* workspace.provide(
        Effect.all({ settling: apply(true), planning: apply(false) }),
      );
      expect(reported(settling.resolution)).toEqual(reported(planning.resolution));
      expect(settling.steps.some((step) => step.label === PACK && step.settled)).toBe(current);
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
  "reports the Pack current with the evidence the Pack planner reports when $condition",
  ({ change }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          yield* change(workspace.root, registry);
          const before = workspace.snapshot();

          const planned = yield* apply(false);
          const settled = yield* apply(true);
          expect(settled.steps.map((step) => [step.label, step.settled !== undefined])).toEqual([
            [PACK, true],
          ]);
          expect(settled.acquired).toEqual([]);
          expect(settled.resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
            [PACK, "unchanged"],
          ]);
          expect(planned.resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
            [PACK, "unchanged"],
          ]);
          expect(settled.resolution.releaseAge).toEqual(planned.resolution.releaseAge);
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "plans a Pack with an MCP connection member as it does when no Pack is reported current",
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

          const settling = yield* preview(true);
          expect(outcome(settling)).toEqual(outcome(yield* preview(false)));
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.settled)).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect(
  "plans a Pack from an HTTP archive as it does when no Pack is reported current",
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

          const settling = yield* preview(true);
          expect(outcome(settling)).toEqual(outcome(yield* preview(false)));
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.settled)).toEqual([]);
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
          const planned = yield* apply(false);
          const settled = yield* apply(true);
          expect(planned.resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
            [`${PACK}, @acme/packs/reviewing`, "unchanged"],
          ]);
          expect(settled.resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
            [PACK, "unchanged"],
            ["@acme/packs/reviewing", "unchanged"],
          ]);

          registry.writeSkill("review", ADVANCED);
          const settling = yield* preview(true);
          expect(outcome(settling)).toEqual(outcome(yield* preview(false)));
          expect(outcome(settling)).toEqual([
            expect.objectContaining({ id: `${PACK}, @acme/packs/reviewing` }),
          ]);
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.settled)).toEqual([]);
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
  "plans Packs that share a member as they are planned when no Pack is reported current when one of them $change",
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

          const settling = yield* preview(true);
          expect(outcome(settling)).toEqual(outcome(yield* preview(false)));
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.settled)).toEqual([]);

          const { resolution } = yield* apply(true);
          expect(resolution.units.map((unit) => [unit.id, unit.state])).toEqual(applied);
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
          const planned = yield* apply(false);
          const settled = yield* apply(true);
          expect(planned.resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
            [`skills/review, ${PACK}`, "unchanged"],
          ]);
          expect(settled.resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
            ["skill:review", "unchanged"],
            [PACK, "unchanged"],
          ]);

          // Another member advances: the Pack is planned, and so is the
          // member the workspace declares, in the one closure.
          registry.writeRule("policy", ADVANCED);
          const settling = yield* preview(true);
          expect(outcome(settling)).toEqual(outcome(yield* preview(false)));
          expect(outcome(settling)).toEqual([
            expect.objectContaining({ id: `skills/review, ${PACK}` }),
          ]);
          if (settling._tag === "Success")
            expect(steps(settling.success.candidate).filter((step) => step.settled)).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

it.effect.each([true, false])(
  "refuses a Pack whose workspace source authority changed before it applies (settled: %s)",
  (settlesPacks) => {
    const { workspace, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          expect(steps(candidate).map((step) => step.settled !== undefined)).toEqual([
            settlesPacks,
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
          const { resolution } = yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          ).pipe(Effect.provideService(OperationLifecycle, authoringWhenApplyStarts));

          expect(resolution.units).toMatchObject([
            {
              id: PACK,
              state: "failed",
              error: {
                category: "conflict",
                detail: "Workspace source authority changed before the pack transition applied",
              },
            },
          ]);
        }).pipe(Effect.provideService(SettlesCurrentPacks, settlesPacks)),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);

/** Changes made while the update observes, after it found the Pack current. */
const WHILE_PLANNING: ReadonlyArray<{
  readonly change: string;
  readonly make: (root: string, registry: FileRegistry) => void;
}> = [
  {
    change: "a member's native output is removed",
    make: (root) => fs.rmSync(nodePath.join(root, ".claude/skills/review"), { recursive: true }),
  },
  {
    change: "a member's canonical content is edited",
    make: (root, registry) =>
      fs.appendFileSync(
        nodePath.join(root, fileRegistryPackagePath(registry, "skills", "review"), "src/SKILL.md"),
        "\nEdited.\n",
      ),
  },
  {
    change: "the Pack's canonical manifest is edited",
    make: (root, registry) =>
      fs.appendFileSync(
        nodePath.join(root, fileRegistryPackagePath(registry, "packs", "toolkit"), "pack.json"),
        "\n",
      ),
  },
];

// The candidate is sealed after the observation, so its fingerprint already
// covers each change: only the repeated observation under the lock refuses it.
it.effect.each(WHILE_PLANNING)(
  "refuses the candidate as stale when $change while the update plans",
  ({ make }) => {
    const { workspace, registry, cleanup } = installedToolkit();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack(PACK);
          const provider = yield* ConfiguredAgentOutcomesProvider;
          const observeSkills = provider.byExtensionType.skill;
          if (observeSkills === undefined) throw new Error("No skill observer is provided.");
          let changed = false;
          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({})).pipe(
            Effect.provideService(ConfiguredAgentOutcomesProvider, {
              byExtensionType: {
                ...provider.byExtensionType,
                skill: (request) =>
                  observeSkills(request).pipe(
                    Effect.tap(() =>
                      Effect.sync(() => {
                        if (changed) return;
                        changed = true;
                        make(workspace.root, registry);
                      }),
                    ),
                  ),
              },
            }),
          );
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          expect(steps(candidate).map((step) => step.settled !== undefined)).toEqual([true]);

          const after = workspace.snapshot();
          const fresh = yield* isExecutionCandidateFresh(candidate.execution);
          const { resolution } = yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );

          expect(changed).toBe(true);
          expect(fresh).toBe(true);
          expect(resolution.blocking?.class).toBe("stale-candidate");
          expect(resolution.units.filter((unit) => unit.state === "unchanged")).toEqual([]);
          expect(workspace.snapshot()).toEqual(after);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  120_000,
);
