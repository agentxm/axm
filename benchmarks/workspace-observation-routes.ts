import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import {
  retirementChallengeStages,
  retirementStat,
  validRetirementVariant,
} from "./workspace-observation-retirements.js";
/** Exercise the source entry point over the shared, disposable process fixture corpus. */
import { nativeRead } from "./workspace-observation-causes.js";
import {
  nativeBoundary,
  restoredSkillDirectories,
  unrelatedSubagentReads,
  packMembershipDirectoryViolations,
  selectedReadBudget,
} from "./workspace-observation-boundaries.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { captureEvidenceInputs } from "@agentxm/test-reporting/specification-evidence";
import { runVerificationCommand } from "../scripts/verification-process.js";
import { fileURLToPath } from "node:url";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import * as Schema from "effect/Schema";
import { resolveAxmCacheRootPure } from "@agentxm/host-primitives";
import {
  copyTemplate,
  prepareObservabilityFixtures,
  type ObservabilityScenario,
  type PrepareInvocation,
  type WorkspaceTemplate,
} from "./observability-fixtures.js";
import {
  discoverObservabilityRoutes,
  makeObservabilityCoverage,
} from "./observability-coverage.js";
import { prepareObservabilityModeFixtures } from "./observability-mode-fixtures.js";
import {
  digest,
  runObservedProcess,
  snapshotDigest,
  snapshotTree,
} from "./observability-process.js";
import { fixtureFailure, ObservabilityBenchmarkFailure } from "./observability-contract.js";
import { hookAuthoringScenarios } from "./workspace-observation-authoring.js";
import { controlScenarios } from "./workspace-observation-controls.js";
import {
  explicitRegistryScenarios,
  registrySources,
  selectedRegistryId,
} from "./workspace-observation-registry.js";
import { membershipScenarios } from "./workspace-observation-membership.js";
import {
  knowledgeObservationScenarios,
  knowledgeQueryCases,
  conceptRelative,
} from "./workspace-observation-knowledge.js";
import { inputCoverage, readCommandAllocation } from "./workspace-observation-inputs.js";

const repo = fileURLToPath(new URL("..", import.meta.url));
const main = path.join(repo, "apps/cli/src/main.ts");
const challengeAvailable = fs.existsSync(
  path.join(
    repo,
    "packages/core/workspace-kernel/src/workspace-state/workspace/workspace-operations.ts",
  ),
);
const probe = path.join(repo, "benchmarks/workspace-observation-probe.ts");
const probeResult = Schema.fromJsonString(
  Schema.Struct({
    operands: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int)),
    directories: Schema.Int,
    userCpuMicros: Schema.Int,
    systemCpuMicros: Schema.Int,
    peakRssKiB: Schema.Int,
    workspaceListings: Schema.Int,
    demandComparisons: Schema.optional(
      Schema.Record(
        Schema.String,
        Schema.Struct({
          compared: Schema.Int,
          failedAnswers: Schema.Int,
          underlying: Schema.Record(Schema.String, Schema.Int),
        }),
      ),
    ),
    registryExtractions: Schema.Array(
      Schema.Struct({
        stage: Schema.String,
        files: Schema.Int,
        bytes: Schema.Int,
      }),
    ),
    workspaceReads: Schema.Array(nativeRead),
    documentReads: Schema.Array(
      Schema.Struct({
        target: Schema.String,
        operation: Schema.String,
        outcome: Schema.optionalKey(Schema.Literals(["present", "missing", "failure"])),
        holder: Schema.Boolean,
        spans: Schema.Array(Schema.Struct({ name: Schema.String, spanId: Schema.String })),
        stack: Schema.Array(Schema.String),
      }),
    ),
    visits: Schema.Array(Schema.Literals(["unlocked", "locked"])),
  }),
);
NodeRuntime.runMain(
  Effect.scoped(
    Effect.gen(function* () {
      const beforeSource = captureEvidenceInputs(repo, {
        runtimeMode: "source",
        runtimeOutputs: [],
      });
      const revision = beforeSource.revision;
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const dirty = runVerificationCommand(
        ChildProcess.make("git", ["status", "--porcelain"], { cwd: repo }),
      ).pipe(Effect.map(({ stdout }) => stdout.length > 0));
      const initiallyModified = yield* dirty;
      let modified = initiallyModified;
      let inputsStable = false;
      const output = path.resolve(
        process.env["AXM_WORKSPACE_ROUTE_OUTPUT"] ??
          path.join(repo, "test-results/workspace-observation-routes"),
      );
      fs.mkdirSync(output, { recursive: true });
      const run = fs.mkdtempSync(path.join(output, "run-"));
      const tmp = yield* Effect.acquireRelease(
        Effect.sync(() =>
          fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-route-fixtures-"))),
        ),
        (root) => Effect.sync(() => fs.rmSync(root, { recursive: true, force: true })),
      );
      const invocationRoot = path.join(tmp, "invocations");
      let invocations = 0;
      const invoke = (
        fixture: { readonly workspace: string; readonly home: string },
        args: ReadonlyArray<string>,
        options?: {
          readonly json?: boolean;
          readonly environment?: Readonly<Record<string, string>>;
          readonly expectedExitCode?: number | "nonzero";
          readonly record?: string;
        },
      ) =>
        Effect.gen(function* () {
          const result = yield* runObservedProcess({
            executable: main,
            prefix: [
              process.execPath,
              "--conditions=axm-source",
              ...(options?.record === undefined ? [] : ["--preload", probe]),
              ...(options?.environment?.["AXM_REPLAY_RETIREMENT"]
                ? [
                    "--preload",
                    path.join(repo, "benchmarks/workspace-observation-retirement-replay.ts"),
                  ]
                : []),
            ],
            args: [...args, ...(options?.json === false ? [] : ["--json"]), "--non-interactive"],
            cwd: fixture.workspace,
            environment: {
              PATH: process.env["PATH"],
              TMPDIR: fs.realpathSync(os.tmpdir()),
              // Source compilation has its own cache and must not masquerade as an AXM home mutation.
              BUN_RUNTIME_TRANSPILER_CACHE_PATH: path.join(tmp, "source-transpiler-cache"),
              HOME: fixture.home,
              AXM_USER_HOME: fixture.home,
              XDG_CACHE_HOME: path.join(fixture.home, "cache"),
              AXM_TELEMETRY: "0",
              AXM_NO_UPDATE_CHECK: "1",
              CI: "1",
              GIT_CONFIG_NOSYSTEM: "1",
              GIT_TERMINAL_PROMPT: "0",
              NO_COLOR: "1",
              ...(options?.record === undefined
                ? {}
                : {
                    AXM_WORKSPACE_PROBE_OUTPUT: options.record,
                    AXM_WORKSPACE_FIXTURE_ROOT: tmp,
                    AXM_WORKSPACE_WORK_DETAIL: "1",
                    ...(challengeAvailable ? { AXM_WORKSPACE_DEMAND_CHALLENGE: "1" } : {}),
                  }),
              ...options?.environment,
            },
            measureRss: false,
            artifacts: path.join(invocationRoot, String(invocations++)),
          });
          if (
            options?.expectedExitCode === "nonzero"
              ? result.exitCode === 0
              : result.exitCode !== (options?.expectedExitCode ?? 0)
          )
            return yield* fixtureFailure(
              `Command ${args[0] ?? "axm"} exited with ${result.exitCode}, expected ${String(options?.expectedExitCode ?? 0)}. ${result.stderr.slice(-600)}`,
            );
          return result;
        });
      const prepare: PrepareInvocation = invoke;
      const inventory = {
        workspace: path.join(tmp, "inventory"),
        home: path.join(tmp, "empty-home"),
      };
      fs.mkdirSync(inventory.workspace);
      fs.mkdirSync(inventory.home);
      const tree = yield* discoverObservabilityRoutes((route) =>
        Effect.map(
          invoke(inventory, [...(route ? route.split(" ") : []), "--help"]),
          (result) => result.stdout,
        ),
      );
      const fixtures = yield* prepareObservabilityFixtures(
        path.join(tmp, "templates"),
        prepare,
        "direct",
      );
      const defaults = yield* prepareObservabilityModeFixtures({
        root: path.join(tmp, "modes"),
        scenarios: fixtures.scenarios,
        commands: tree,
        invoke: prepare,
      });
      const scenarioMap = new Map(
        [...fixtures.scenarios, ...defaults].map((scenario) => [scenario.id, scenario]),
      );
      const removeHook = scenarioMap.get("typed/hooks/uninstall");
      if (!removeHook?.prepare)
        return yield* fixtureFailure("Missing installed Hook source fixture.");
      const prepareHook = removeHook.prepare;
      const neighbor = "retained-native-neighbor";
      const packageName = "bench-hooks";
      const installedEntry = (fixture: WorkspaceTemplate, name: string) => {
        const store = path.join(fixture.workspace, "agent_extensions");
        const entries = fs
          .readdirSync(store, { recursive: true, encoding: "utf8" })
          .filter((relative) => path.basename(relative) === name);
        return entries.length === 1 && entries[0] ? path.join(store, entries[0]) : undefined;
      };
      const sharedRemoval = "controls/hooks-uninstall-with-neighbor";
      scenarioMap.set(sharedRemoval, {
        ...removeHook,
        id: sharedRemoval,
        prepare: (fixture, invoke) =>
          Effect.gen(function* () {
            yield* prepareHook(fixture, invoke);
            const installed = installedEntry(fixture, packageName);
            if (!installed) return yield* fixtureFailure("Expected one installed Hook.");
            fs.writeFileSync(path.join(path.dirname(installed), neighbor), "preserved");
          }),
        verify: ({ fixture }) =>
          Effect.gen(function* () {
            const kept = installedEntry(fixture, neighbor);
            if (
              !kept ||
              fs.readFileSync(kept, "utf8") !== "preserved" ||
              installedEntry(fixture, packageName) !== undefined
            )
              return yield* fixtureFailure("The Hook must withdraw without removing its neighbor.");
            return { assertions: ["The Hook was removed and its neighboring file survived."] };
          }),
      });
      const addMode = (
        baseId: string,
        id: string,
        args: ReadonlyArray<string>,
        prepare?: ObservabilityScenario["prepare"],
        expectedExitCode?: number,
      ) => {
        const base = scenarioMap.get(baseId);
        if (base === undefined) throw fixtureFailure("Missing mode fixture source: " + baseId);
        scenarioMap.set(id, {
          ...base,
          verify: ({ stdout }) =>
            Effect.gen(function* () {
              const document = yield* Schema.decodeUnknownEffect(
                Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
              )(stdout);
              if (id === "selection/check-lint") {
                yield* Schema.decodeUnknownEffect(
                  Schema.Struct({
                    mode: Schema.Literal("query"),
                    outcome: Schema.Literal("completed"),
                    result: Schema.Struct({
                      verdict: Schema.Struct({ ok: Schema.Literal(false) }),
                    }),
                  }),
                )(document);
              }
              if (id === "selection/sync-one-type") {
                yield* Schema.decodeUnknownEffect(
                  Schema.Struct({
                    mode: Schema.Literal("preview"),
                    outcome: Schema.Literal("previewed"),
                    result: Schema.Struct({ divergence: Schema.Literal(true) }),
                  }),
                )(document);
              }
              return {
                assertions:
                  id === "selection/check-lint" || id === "selection/sync-one-type"
                    ? ["The product reports the expected nonzero assessment or preview divergence."]
                    : [],
              };
            }),
          id,
          args,
          ...(prepare === undefined ? {} : { prepare }),
          ...(expectedExitCode === undefined ? {} : { expectedExitCode }),
        });
      };
      addMode("group/root", "selection/bare-root", []);
      for (const flags of [
        ["--outdated"],
        ["--archived"],
        ["--deprecated"],
        ["--archived", "--deprecated"],
        ["--type", "skill"],
        ["--scope", "user"],
      ]) {
        addMode(
          "registry/1/list/warm/baseline",
          "selection/list-" + flags.map((flag) => flag.replaceAll("-", "")).join("-"),
          ["list", ...flags],
        );
      }
      for (const flags of [
        ["--all"],
        ["--path", ".agents/skills/bench-001"],
        ["--type", "skill", "bench-001"],
      ]) {
        addMode("installed/show", "selection/show-" + flags[0]?.slice(2), ["show", ...flags]);
      }
      addMode(
        "installed/check",
        "selection/check-lint",
        ["check", "--all", "--checks", "lint"],
        undefined,
        1,
      );
      addMode("registry/1/view/cold/baseline", "selection/view-field", [
        "view",
        "@acme/skills/bench-001",
        "version",
      ]);
      addMode("registry/1/view/cold/baseline", "selection/view-name", [
        "view",
        "bench-001",
        "--type",
        "skill",
      ]);
      const repeatId = "selection/install-satisfied";
      const repeatArgs = ["install", "@acme/skills/bench-001@^2.0.0"];
      addMode("registry/1/install/cold/baseline", repeatId, repeatArgs, (fixture, invoke) =>
        invoke(fixture, repeatArgs).pipe(Effect.asVoid),
      );
      const namedId = "selection/update-among-neighbors";
      addMode(
        "registry/10/sync-restore/cold/baseline",
        namedId,
        ["update", "@acme/skills/bench-001"],
        (fixture, invoke) => invoke(fixture, ["sync"]).pipe(Effect.asVoid),
      );
      addMode("registry/1/update/warm/baseline", "selection/update-target", [
        "update",
        "@acme/skills/bench-001",
        "--preview",
      ]);
      addMode("registry/1/update/warm/baseline", "selection/update-reinstall", [
        "update",
        "@acme/skills/bench-001",
        "--reinstall",
        "--preview",
      ]);
      addMode(
        "registry/1/sync-restore/warm/baseline",
        "selection/sync-one-type",
        ["sync", "--type", "skill", "--preview", "--fail-on-change"],
        undefined,
        1,
      );
      addMode("local/lint", "selection/lint-staged", ["lint", "--staged"], (fixture) =>
        Effect.forEach(
          [
            ["init", "--quiet"],
            ["add", "--all"],
          ],
          (args) =>
            runVerificationCommand(
              ChildProcess.make("git", args, {
                cwd: fixture.workspace,
                env: { PATH: process.env["PATH"], HOME: fixture.home, GIT_CONFIG_NOSYSTEM: "1" },
              }),
            ),
          { discard: true },
        ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner)),
      );
      const knowledge = scenarioMap.get("typed/knowledge/concepts-query");
      const update = scenarioMap.get("registry/1/update/warm/baseline");
      if (knowledge === undefined || update === undefined)
        return yield* fixtureFailure("Missing query or update fixture.");
      for (const item of knowledgeObservationScenarios(knowledge)) scenarioMap.set(item.id, item);
      const noOpId = "registry/1/update/warm/already-current";
      scenarioMap.set(noOpId, {
        ...update,
        id: noOpId,
        prepare: (fixture, invoke) => invoke(fixture, ["update"]).pipe(Effect.asVoid),
        verify: ({ stdout }) =>
          Effect.gen(function* () {
            yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(
                Schema.Struct({
                  ok: Schema.Literal(true),
                  mode: Schema.Literal("apply"),
                  outcome: Schema.Literal("no-op"),
                }),
              ),
            )(stdout);
            return {
              assertions: [
                "The measured, second update reports no change after applying the first update.",
              ],
            };
          }),
      });
      for (const [baseId, family] of [
        ["registry/1/install/cold/baseline", "install"],
        ["typed/skills/handoff", "handoff"],
      ] as const) {
        const base = scenarioMap.get(baseId);
        if (base === undefined)
          return yield* fixtureFailure("Missing membership source fixture: " + baseId);
        for (const item of membershipScenarios(base, family)) scenarioMap.set(item.id, item);
      }
      const hook = scenarioMap.get("typed/hooks/new");
      const imported = scenarioMap.get("typed/hooks/import");
      if (!hook || !imported) return yield* fixtureFailure("Missing native Hook fixtures.");
      for (const item of hookAuthoringScenarios(hook, imported)) scenarioMap.set(item.id, item);
      for (const item of controlScenarios(scenarioMap)) scenarioMap.set(item.id, item);
      for (const item of explicitRegistryScenarios(scenarioMap)) scenarioMap.set(item.id, item);
      const schema = scenarioMap.get("local/schema");
      const token = scenarioMap.get("auth/token-show");
      if (!schema || !token)
        return yield* fixtureFailure(
          "The command-schema and authenticated token fixtures are required.",
        );
      scenarioMap.set("selection/schema-field", {
        ...schema,
        id: "selection/schema-field",
        args: ["schema", "list", "--field", "outcome"],
        verify: ({ stdout }) =>
          Schema.decodeUnknownEffect(
            Schema.fromJsonString(
              Schema.Struct({
                "x-axm-field": Schema.Literal("outcome"),
                "x-axm-validates": Schema.Literal("field-value"),
              }),
            ),
          )(stdout).pipe(
            Effect.as({
              assertions: [
                "The schema describes the selected outcome field independently of the workspace.",
              ],
            }),
          ),
      });
      scenarioMap.set("selection/token-show-registry", {
        ...token,
        id: "selection/token-show-registry",
        args: [...token.args, "--registry", "auth"],
        verify: ({ stdout }) =>
          Effect.gen(function* () {
            if (!/^axm_\S+$/u.test(stdout.trim()) || (token.requests?.().length ?? 0) !== 0)
              return yield* fixtureFailure(
                "The named Registry must select its established local session without a network request.",
              );
            return {
              assertions: [
                "The explicitly selected Registry yields its authenticated session without network access.",
              ],
            };
          }),
      });
      const scenarios = [...scenarioMap.values()];
      const allocated = readCommandAllocation(repo);
      const registered = new Set(tree.map(({ command }) => command));
      if (
        Object.keys(allocated.routes).length !== registered.size ||
        Object.keys(allocated.routes).some((route) => !registered.has(route))
      )
        return yield* fixtureFailure("The dispatched public tree and behavior allocation differ.");
      const coverage = makeObservabilityCoverage(scenarios, tree);
      const outstanding = coverage.filter((entry) => entry.status !== "implemented");
      if (outstanding.length)
        return yield* fixtureFailure("Missing fixtures: " + JSON.stringify(outstanding));
      const filter = process.env["AXM_WORKSPACE_ROUTE_SCENARIOS"]?.split(",");
      const selected =
        filter === undefined
          ? scenarios
          : filter.map((id) => {
              const scenario = scenarioMap.get(id);
              if (scenario === undefined) throw fixtureFailure("No scenario named " + id);
              return scenario;
            });
      const observations: Array<unknown> = [];
      const successful = new Set<string>();
      let positiveWorkWitnesses = 0;
      const registryWork = new Map<string, string>();
      const knowledgeReads = new Map<string, number>();
      const membershipReads = new Map<string, number>();
      const failures: Array<{ scenario: string; detail: string }> = [];
      const save = Effect.fnUntraced(function* (complete: boolean) {
        const inputs =
          successful.size + failures.length === selected.length
            ? yield* inputCoverage(
                repo,
                allocated,
                scenarios.filter((item) => successful.has(item.id)),
              )
            : {};
        fs.writeFileSync(
          path.join(run, "report.json"),
          JSON.stringify(
            {
              revision,
              modified,
              inputsStable,
              sourceDigest: beforeSource.sourceDigest,
              complete,
              fullCampaign: filter === undefined,
              expectedScenarios: scenarios.map(({ id }) => id),
              selected: selected.map(({ id }) => id),
              tree,
              scope:
                "Actual source CLI dispatch, process outcome, native file operands and fixture assertions. Flag inputs without a receipt require evidence from another executable or a new fixture.",
              declaredCoverage: coverage,
              ...inputs,
              executedCoverage: makeObservabilityCoverage(
                scenarios.filter((scenario) => successful.has(scenario.id)),
                tree,
              ),
              observations,
              failures,
            },
            null,
            2,
          ) + "\n",
        );
      });
      yield* save(false);
      const execute = Effect.fnUntraced(function* (scenario: ObservabilityScenario) {
        yield* fixtures.activate(scenario);
        if (scenario.activate !== undefined) yield* scenario.activate;
        const fixture = copyTemplate(scenario.template, path.join(tmp, "sample"));
        const sentinel = path.join(fixture.workspace, "workspace-observation-fixture", "ordinary");
        fs.mkdirSync(sentinel, { recursive: true });
        if (scenario.prepare !== undefined) yield* scenario.prepare(fixture, prepare);
        if (scenario.external !== undefined) yield* scenario.external.reset;
        scenario.registry?.reset(true);
        const cacheRoot = resolveAxmCacheRootPure(path.join, process.platform, ".", {
          axmUserHome: ".",
        })
          .split(path.sep)
          .join("/");
        const roots = [fixture.workspace, fixture.home];
        const homeState = () =>
          snapshotTree(fixture.home, roots).filter(
            (entry) =>
              entry.path !== cacheRoot &&
              !entry.path.startsWith(cacheRoot + "/") &&
              !(entry.kind === "directory" && cacheRoot.startsWith(entry.path + "/")),
          );
        const state = (home: ReturnType<typeof homeState>) => ({
          workspace: snapshotDigest(snapshotTree(fixture.workspace, roots)),
          home: snapshotDigest(home),
          external: digest(
            JSON.stringify(
              scenario.external?.protectedState?.() ?? scenario.external?.snapshot() ?? null,
            ),
          ),
        });
        const initialHome = homeState();
        const before = state(initialHome);
        const artifacts = path.join(run, scenario.id);
        fs.mkdirSync(artifacts, { recursive: true });
        const record = path.join(artifacts, "filesystem.json");
        const startedAtMillis = yield* Clock.currentTimeMillis;
        const result = yield* invoke(fixture, scenario.args, { record, ...scenario });
        const endedAtMillis = yield* Clock.currentTimeMillis;
        const finalHome = homeState();
        const after = state(finalHome);
        if (scenario.preserveState || scenario.args.includes("--preview")) {
          let protectedHome = finalHome;
          if (result.exitCode !== 0 && scenario.json !== false) {
            const diagnostic = yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(
                Schema.Struct({
                  diagnosticId: Schema.optional(Schema.String.check(Schema.isUUID())),
                }),
              ),
            )(result.stdout);
            if (diagnostic.diagnosticId !== undefined) {
              const retained = ".axm/diagnostics/" + diagnostic.diagnosticId + ".json";
              const file = path.join(fixture.home, retained);
              const identity = yield* Schema.decodeUnknownEffect(
                Schema.fromJsonString(Schema.Struct({ eventId: Schema.String })),
              )(fs.readFileSync(file, "utf8"));
              if (
                identity.eventId !== diagnostic.diagnosticId ||
                initialHome.some((entry) => entry.path === retained)
              )
                return yield* fixtureFailure(
                  "A diagnostic must be newly bound to this invocation.",
                );
              protectedHome = finalHome.filter(
                (entry) =>
                  entry.path !== retained &&
                  !(
                    entry.kind === "directory" &&
                    retained.startsWith(entry.path + "/") &&
                    !initialHome.some((old) => old.path === entry.path)
                  ),
              );
            }
          }
          if (
            before.workspace !== after.workspace ||
            before.external !== after.external ||
            before.home !== snapshotDigest(protectedHome)
          ) {
            const prior = new Map(initialHome.map((entry) => [entry.path, JSON.stringify(entry)]));
            const next = new Map(protectedHome.map((entry) => [entry.path, JSON.stringify(entry)]));
            const changedHome = [...new Set([...prior.keys(), ...next.keys()])].filter(
              (name) => prior.get(name) !== next.get(name),
            );
            return yield* fixtureFailure(
              "Preview changed protected state in " +
                scenario.id +
                ": " +
                JSON.stringify({ before, after, changedHome }),
            );
          }
        }
        const observed = yield* Schema.decodeUnknownEffect(probeResult)(
          fs.readFileSync(record, "utf8"),
        );
        if (
          registrySources.some((id) => scenario.id === id || scenario.id === selectedRegistryId(id))
        ) {
          const reads = observed.documentReads.filter(
            (row) => row.target === "<workspace>/axm.json",
          ).length;
          const http = (scenario.requests?.() ?? scenario.registry?.timeline() ?? []).map(
            ({ key, status }) => [key, status],
          );
          registryWork.set(scenario.id, JSON.stringify({ reads, http }));
        }
        if (knowledgeQueryCases.some((id) => id === scenario.id)) {
          const reads = observed.operands["<workspace>/" + conceptRelative];
          knowledgeReads.set(
            scenario.id,
            (reads?.["readFile"] ?? 0) + (reads?.["promises.readFile"] ?? 0),
          );
        }
        if (scenario.id === noOpId || scenario.id === repeatId) {
          const requests = scenario.registry?.timeline();
          if (
            requests === undefined ||
            requests.some(
              (request) => scenario.id === repeatId || !request.key.includes('"purpose":"select"'),
            ) ||
            observed.registryExtractions.length !== 0 ||
            before.workspace !== after.workspace
          )
            return yield* fixtureFailure(
              "Unexpected work in " +
                scenario.id +
                ": " +
                JSON.stringify({
                  requests,
                  extractions: observed.registryExtractions,
                  changed: before.workspace !== after.workspace,
                }),
            );
        }
        if (scenario.id === namedId) {
          const manifests = Object.entries(observed.operands).filter(
            ([file, calls]) =>
              file.startsWith("<workspace>/agent_extensions/") &&
              file.endsWith("/SKILL.md") &&
              (calls["readFile"] ?? 0) + (calls["promises.readFile"] ?? 0) > 0,
          );
          // The selected package is validated both on disk and in its staging directory.
          if (
            !manifests.some(([file]) => file.endsWith("/bench-001/src/SKILL.md")) ||
            manifests.some(
              ([file]) => !/\/bench-001(?:\.axm-staging)?\/src\/SKILL\.md$/u.test(file),
            )
          )
            return yield* fixtureFailure(
              "Only the selected Skill manifest should be read: " + JSON.stringify(manifests),
            );
        }
        // Each Skill in the Registry restore fixture has a distinct archive.
        if (scenario.condition.source === "registry" && scenario.id.includes("/sync-restore/")) {
          if (
            observed.registryExtractions.length !== scenario.condition.extensions ||
            observed.registryExtractions.some(({ files, bytes }) => files < 1 || bytes < 1)
          )
            return yield* fixtureFailure(
              "Expected one populated extraction per restored Skill: " +
                JSON.stringify(observed.registryExtractions),
            );
          if (
            scenario.condition.cache === "warm" &&
            scenario.registry?.timeline().some((request) => request.archiveBody) !== false
          )
            return yield* fixtureFailure("A warm restore must not download an archive body.");
        }
        if (scenario.id === noOpId)
          for (const file of ["axm.json", "axm.lock"]) {
            const target = "<workspace>/" + file;
            const reads = observed.documentReads.filter((entry) => entry.target === target);
            const native = observed.operands[target];
            if (
              reads.length === 0 ||
              reads.some((entry) => entry.spans.length === 0) ||
              reads.length !== (native?.["readFile"] ?? 0) + (native?.["promises.readFile"] ?? 0)
            )
              return yield* fixtureFailure("Missing physical read attribution for " + target);
          }
        const selectedHook =
          scenario.id === "selection/hook-authoring"
            ? 11
            : scenario.id === "selection/hook-import-resource"
              ? 10
              : undefined;
        if (selectedHook !== undefined) {
          const locked = observed.documentReads.filter((read) => read.holder);
          if (
            locked.filter((read) => read.target === "<workspace>/axm.json").length > selectedHook ||
            locked.filter((read) => read.target === "<workspace>/axm.lock").length > 4
          ) {
            return yield* fixtureFailure(
              "An inactive Hook declaration exceeded its single-publication document budget.",
            );
          }
        }
        if (scenario.id === noOpId) {
          // The HTTP Registry additionally selects its configured source before update preparation.
          // Neither preparation nor independent admission should rerun either document reader.
          for (const [name, unlocked] of [
            ["axm.json", 3],
            ["axm.lock", 2],
          ] as const) {
            const reads = observed.documentReads.filter(
              (entry) => entry.target === "<workspace>/" + name,
            );
            if (
              reads.filter((entry) => entry.holder).length !== 1 ||
              reads.filter((entry) => !entry.holder).length > unlocked
            )
              return yield* fixtureFailure(
                "The current update exceeded its separate source-selection, preparation or admission budget.",
              );
          }
        }
        if (scenario.id.startsWith("membership/")) {
          membershipReads.set(
            scenario.id,
            observed.documentReads.filter((row) => row.target === "<workspace>/axm.json").length,
          );
          if (
            scenario.id.endsWith("/different") &&
            ((scenario.registry?.timeline().length ?? 0) > 0 ||
              observed.operands["<workspace>/skills-lock.json"] !== undefined)
          )
            return yield* fixtureFailure(
              "An inadmissible membership request performed acquisition or handoff preparation.",
            );
        }
        const verification =
          scenario.verify === undefined
            ? undefined
            : yield* scenario.verify({
                fixture,
                phase: "preflight",
                artifacts,
                ...result,
                startedAtMillis,
                endedAtMillis,
              });
        const group = tree.some((node) => node.group && node.command === scenario.command);
        const workspaceInputs = Object.entries(observed.operands).filter(
          ([name]) => name.startsWith("<workspace>/") && name !== "<workspace>/",
        );
        const envelope =
          scenario.json === false
            ? undefined
            : yield* Schema.decodeUnknownEffect(
                Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
              )(result.stdout);
        if (
          (scenario.id === repeatId && envelope?.["outcome"] !== "no-op") ||
          (scenario.id === namedId && envelope?.["outcome"] !== "applied")
        )
          return yield* fixtureFailure("Unexpected selection outcome: " + scenario.id);
        const args = scenario.args.map((word) =>
          word.replaceAll(fixture.workspace, "<workspace>").replaceAll(fixture.home, "<home>"),
        );
        const wireType = typeof envelope?.["type"] === "string" ? envelope["type"] : undefined;
        const boundary = nativeBoundary(scenario.command, group, wireType, args, observed.operands);
        if (boundary && boundary.violations.length > 0)
          return yield* fixtureFailure(
            "Unexpected workspace demand in " +
              scenario.id +
              ": " +
              JSON.stringify(boundary.violations),
          );
        if (boundary?.authority === "Registry selection and credentials") {
          for (const target of ["<workspace>/axm.json", "<home>/.axm/workspace/axm.json"]) {
            const calls = observed.operands[target];
            const real = target.startsWith("<workspace>")
              ? path.join(fixture.workspace, "axm.json")
              : path.join(fixture.home, ".axm", "workspace", "axm.json");
            const expected = fs.existsSync(real) ? "present" : "missing";
            const actual = observed.documentReads.filter((read) => read.target === target);
            if (
              calls?.["readFile"] !== 1 ||
              (calls["access"] ?? 0) !== 0 ||
              actual.length !== 1 ||
              actual[0]?.outcome !== expected
            )
              return yield* fixtureFailure(
                "Registry selection must resolve each optional settings document in a single native read: " +
                  target,
              );
          }
        }
        if (challengeAvailable) {
          if (
            [
              "typed/mcps/install",
              "controls/mcp-install-workspace",
              "typed/hooks/install",
              "typed/mcps/update",
              "controls/mcp-update-workspace",
              "preview/mcps-update",
              "typed/subagents/install",
              "typed/subagents/update",
              "typed/rules/install",
              "typed/rules/update",
              "typed/knowledge/install",
              "typed/knowledge/update",
            ].includes(scenario.id)
          ) {
            const [prepared] = observed.registryExtractions;
            if (
              observed.registryExtractions.length !== 1 ||
              prepared?.stage !== "planning-acquisition" ||
              prepared.files < 1 ||
              prepared.bytes < 1
            )
              return yield* fixtureFailure(
                "Expected one populated Registry extraction across preparation and any admitted acquisition: " +
                  JSON.stringify(observed.registryExtractions),
              );
          }
          const selectedReads = selectedReadBudget(
            scenario.id,
            observed.documentReads,
            observed.workspaceReads,
            observed.operands,
          );
          if (selectedReads.length) return yield* fixtureFailure(selectedReads.join(" "));
          const memberships = packMembershipDirectoryViolations(scenario.id, observed.operands);
          if (memberships.length)
            return yield* fixtureFailure(
              "Pack membership expected one listing of each selected authored directory: " +
                memberships.join(", "),
            );
          const frontier = restoredSkillDirectories(
            scenario.id,
            observed.operands,
            observed.workspaceReads,
          );
          if (frontier.length) return yield* fixtureFailure(frontier.join(" "));
        }
        const unrelated = unrelatedSubagentReads(scenario.id, observed.operands);
        if (unrelated.length)
          return yield* fixtureFailure(
            "Subagent command observed unrelated agent configuration or Skills: " +
              JSON.stringify(unrelated),
          );
        if (scenario.id === "registry/1/list/warm/baseline") {
          for (const input of ["axm.json", "axm.lock"]) {
            const native = observed.operands["<workspace>/" + input];
            if ((native?.["readFile"] ?? 0) + (native?.["promises.readFile"] ?? 0) === 0)
              return yield* fixtureFailure(
                "The native recorder missed the positive file read control: " + input,
              );
          }
        }
        if (boundary && observed.workspaceListings > 0)
          return yield* fixtureFailure(
            `Unnecessary workspace directory enumeration during ${scenario.id}: ${observed.workspaceListings} listings.`,
          );
        if (
          (scenario.command === "list" || scenario.command === "lock export") &&
          observed.visits.length > 0
        )
          return yield* fixtureFailure(
            `Unexpected workspace traversal during ${scenario.id}: ${observed.visits.length} visits.`,
          );
        if (observed.visits.length > 0) positiveWorkWitnesses++;
        if (
          envelope !== undefined &&
          typeof envelope["ok"] === "boolean" &&
          envelope["ok"] !== (result.exitCode === 0)
        )
          return yield* fixtureFailure(
            "Machine result and process exit disagree in " + scenario.id,
          );
        if (envelope?.["type"] === "help" && !group && scenario.command !== "help")
          return yield* fixtureFailure(
            "Help reached instead of the requested operation in " + scenario.id,
          );
        // Challenge the same native read independently of the recorded ordinary process.
        // Repeat the ordinary fixture setup so the native decision sees the same starting state.
        for (const stage of retirementChallengeStages(scenario.id)) {
          for (const replay of [false, true]) {
            const mode = replay ? "prior" : "live";
            const destination = path.join(tmp, "sample", "replay-" + stage + "-" + mode);
            const trial = copyTemplate(scenario.template, destination);
            if (scenario.prepare) yield* scenario.prepare(trial, prepare);
            const installed = installedEntry(trial, "bench-" + scenario.args[0]);
            if (!installed) return yield* fixtureFailure("Missing retirement challenge package.");
            const before = snapshotDigest(snapshotTree(installed, []));
            const selected = stage === "package" ? installed : path.dirname(installed);
            const rejected = (stage === "package") !== replay;
            const output = path.join(artifacts, "retirement-" + stage + "-" + mode + ".json");
            const outcome = yield* invoke(trial, scenario.args, {
              expectedExitCode: rejected ? 10 : 0,
              environment: {
                AXM_REPLAY_RETIREMENT: selected,
                AXM_REPLAY_RECEIPT: output,
                AXM_REPLAY_PRIOR_STAT: replay ? "1" : "0",
              },
            });
            const decision = yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(
                Schema.Struct({
                  outcome: Schema.Literals(["applied", "failed"]),
                }),
              ),
            )(outcome.stdout);
            const read = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(retirementStat))(
              fs.readFileSync(output, "utf8"),
            );
            const after = fs.existsSync(installed)
              ? snapshotDigest(snapshotTree(installed, []))
              : undefined;
            const marker = fs.readFileSync(
              path.join(trial.workspace, "agent_extensions", "axm.json"),
              "utf8",
            );
            const variant = {
              ...read,
              stage,
              selected:
                "<workspace>/" + path.relative(trial.workspace, selected).split(path.sep).join("/"),
              outcome: decision.outcome,
              exitCode: outcome.exitCode,
              before,
              after: after ?? null,
              marker,
            };
            if (!validRetirementVariant(variant, stage, replay))
              return yield* fixtureFailure(
                "The retirement challenge did not distinguish the live decision.",
              );
            fs.writeFileSync(output, JSON.stringify(variant));
          }
        }
        successful.add(scenario.id);
        observations.push({
          scenario: scenario.id,
          route: scenario.command,
          json: scenario.json !== false,
          demandComparisons: observed.demandComparisons,
          registryExtractions: observed.registryExtractions,
          wireType,
          args,
          exitCode: result.exitCode,
          durationMs: result.durationMs,
          userCpuMicros: observed.userCpuMicros,
          systemCpuMicros: observed.systemCpuMicros,
          peakRssKiB: observed.peakRssKiB,
          stdoutSha256: digest(result.stdout),
          stderrSha256: digest(result.stderr),
          before,
          after,
          observed: {
            directories: observed.directories,
            workspaceListings: observed.workspaceListings,
            visits: observed.visits,
          },
          workspaceInputs: Object.fromEntries(
            workspaceInputs.filter(([name]) =>
              ["<workspace>/axm.json", "<workspace>/axm.lock", "<workspace>/.axm"].includes(name),
            ),
          ),
          documentReads: Object.fromEntries(
            ["axm.json", "axm.lock"].map((file) => {
              const reads = observed.documentReads.filter(
                (entry) => entry.target === "<workspace>/" + file,
              );
              return [
                file,
                {
                  locked: reads.filter((entry) => entry.holder).length,
                  unlocked: reads.filter((entry) => !entry.holder).length,
                },
              ];
            }),
          ),
          workspacePathsObserved: workspaceInputs.length,
          filesystem: path.relative(run, record),
          filesystemSha256: digest(fs.readFileSync(record, "utf8")),
          mode: envelope?.["mode"],
          ok: envelope?.["ok"],
          outcome: envelope?.["outcome"] ?? envelope?.["type"],
          assertions: verification?.assertions ?? [],
          providerWork: scenario.workExpectations?.() ?? [],
          providerRequests: (scenario.requests?.() ?? scenario.registry?.timeline() ?? []).map(
            ({ key, status, responseBytes }) => ({ key, status, responseBytes }),
          ),
        });
      });
      for (const scenario of selected) {
        const exit = yield* Effect.exit(execute(scenario)).pipe(
          Effect.ensuring(
            Effect.sync(() =>
              fs.rmSync(path.join(tmp, "sample"), { recursive: true, force: true }),
            ),
          ),
        );
        if (Exit.isFailure(exit)) {
          const failure = Cause.squash(exit.cause);
          const detail =
            Cause.isUnknownError(failure) && failure.cause instanceof ObservabilityBenchmarkFailure
              ? failure.cause.message
              : Cause.pretty(exit.cause);
          failures.push({ scenario: scenario.id, detail });
        }
        yield* save(false);
      }
      const afterSource = captureEvidenceInputs(repo, {
        runtimeMode: "source",
        runtimeOutputs: [],
      });
      modified = initiallyModified || (yield* dirty);
      inputsStable =
        revision === afterSource.revision && beforeSource.sourceDigest === afterSource.sourceDigest;
      yield* save(false);
      if (!inputsStable)
        return yield* fixtureFailure(
          "The candidate source changed while the campaign was running.",
        );
      if (failures.length > 0)
        return yield* fixtureFailure(
          `${failures.length} route fixture(s) failed. Inspect ${path.join(run, "report.json")}`,
        );
      for (const id of registrySources) {
        const implicit = registryWork.get(id),
          explicit = registryWork.get(selectedRegistryId(id));
        if (implicit !== undefined && explicit !== undefined && implicit !== explicit)
          return yield* fixtureFailure(
            "Equivalent Registry selection changed physical work for " +
              id +
              ": " +
              JSON.stringify({ implicit, explicit }),
          );
      }
      for (const family of ["install", "handoff"]) {
        const before = membershipReads.get("membership/" + family + "/implicit");
        const explicit = membershipReads.get("membership/" + family + "/matching");
        if (before !== undefined && explicit !== undefined && (before === 0 || before !== explicit))
          return yield* fixtureFailure(
            family +
              " reread settings to verify matching --agent: " +
              JSON.stringify({ before, explicit }),
          );
      }
      if (knowledgeReads.size === knowledgeQueryCases.length) {
        const baseline = knowledgeReads.get(knowledgeQueryCases[0]);
        if (
          baseline === undefined ||
          baseline === 0 ||
          [...knowledgeReads.values()].some((count) => count !== baseline)
        )
          return yield* fixtureFailure(
            "Equivalent Knowledge filters or a relevant document edit changed the underlying read budget: " +
              JSON.stringify(Object.fromEntries(knowledgeReads)),
          );
      }
      if (filter !== undefined) {
        console.log(
          `Executed ${observations.length} selected scenarios. Partial report: ${path.join(run, "report.json")}`,
        );
        return;
      }
      if (
        makeObservabilityCoverage(
          scenarios.filter((scenario) => successful.has(scenario.id)),
          tree,
        ).some((row) => row.status !== "implemented")
      )
        return yield* fixtureFailure(
          "A registered command or mode lacks a successful dispatched fixture.",
        );
      if (positiveWorkWitnesses === 0)
        return yield* fixtureFailure(
          "The native recorder never observed the positive workspace traversal control.",
        );
      yield* save(true);
      console.log(
        `Executed ${observations.length} scenarios across ${tree.length} command nodes. Report: ${path.join(run, "report.json")}`,
      );
    }),
  ).pipe(Effect.provide([NodeServices.layer, FetchHttpClient.layer])),
);
