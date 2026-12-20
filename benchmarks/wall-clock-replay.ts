import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Clock from "effect/Clock";
import { fixtureFailure } from "./observability-contract.js";
/** Repeat outliers from a full instrumented campaign using the same fixture, with probes disabled. */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import assert from "node:assert/strict";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { runVerificationCommand } from "../scripts/verification-process.js";
import * as Cause from "effect/Cause";
import { resolveAxmCacheRootPure } from "@agentxm/host-primitives";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as Schema from "effect/Schema";
import { getStaticTOMLValue, parseTOML } from "toml-eslint-parser";
import {
  copyTemplate,
  prepareObservabilityFixtures,
  type PrepareInvocation,
} from "./observability-fixtures.js";
import { prepareObservabilityModeFixtures } from "./observability-mode-fixtures.js";
import { snapshotDigest, snapshotTree } from "./observability-process.js";
import { gitRevision, jsonFile, median, runSource } from "./mixed-workspace-process.js";
import { readTimingTrace } from "./mixed-workspace-trace.js";
import { readRouteReport, supplementalCases } from "./wall-clock-screen.js";

const file = process.env["AXM_BENCH_ROUTE_REPORT"];
if (!file) throw new Error("Set AXM_BENCH_ROUTE_REPORT to a completed route report");
const report = readRouteReport(file);
const other = process.env["AXM_BENCH_COMPARISON_SCREEN"];
const required = supplementalCases(other ? [report, readRouteReport(other)] : [report]);
const selected = process.env["AXM_BENCH_SCENARIOS"]?.split(",") ?? [...required];
const current = fs.realpathSync(process.env["AXM_BENCH_CANDIDATE"] ?? ".");
const base = process.env["AXM_BENCH_BASELINE"];
const mode = process.env["AXM_BENCH_MODE"] ?? "timing";
const rounds = Number(process.env["AXM_BENCH_ROUNDS"] ?? (mode === "timing" ? "3" : "1"));
if (!["smoke", "timing", "trace"].includes(mode) || !Number.isSafeInteger(rounds) || rounds < 1)
  throw new Error("Invalid replay mode or sample count");
const lockSchema = Schema.Array(
  Schema.Struct({
    id: Schema.String,
    version: Schema.optional(Schema.String),
    commit: Schema.optional(Schema.String),
    tree: Schema.String,
  }),
);
function state(workspace: string, home: string) {
  const entries = snapshotTree(workspace, [workspace, home]);
  const lock = path.join(workspace, "axm.lock");
  const packages = fs.existsSync(lock)
    ? Schema.decodeUnknownSync(lockSchema)(
        getStaticTOMLValue(parseTOML(fs.readFileSync(lock, "utf8")))["package"] ?? [],
      )
    : [];
  const packageState = Object.fromEntries(
    packages.map((p) => [p.id, [p.version ?? p.commit ?? "local", p.tree].join(" ")]),
  );
  const semantic = entries.filter(
    (e) =>
      e.path === "axm.json" ||
      e.path === "axm.lock" ||
      e.path.startsWith("agent_extensions/") ||
      e.path.startsWith("vendor/") ||
      e.path === "AGENTS.md" ||
      e.path.startsWith(".claude/") ||
      e.path.startsWith(".agents/"),
  );
  return {
    workspace: snapshotDigest(entries),
    inputs: snapshotDigest(semantic),
    archives: snapshotDigest(
      snapshotTree(
        path.join(
          resolveAxmCacheRootPure(path.join, process.platform, home, { axmUserHome: home }),
          "archives",
        ),
        [home],
      ),
    ),
    packageState,
    entries,
  };
}
/** Check the user-visible material on outlier paths that have no semantic verifier in the broad route fixture. */
function verifyReplayMaterial(
  id: string,
  args: readonly string[],
  workspace: string,
  changed: readonly string[],
  packages: Readonly<Record<string, string>>,
  changedPaths: readonly string[],
): string[] {
  if (id.startsWith("git/") || id === "path/cold-sync") {
    const name = id.startsWith("git/") ? "bench-git" : "bench-path";
    const payload = fs.readFileSync(
      path.join(workspace, ".claude/skills", name, "SKILL.md"),
      "utf8",
    );
    assert.equal(Object.keys(packages).length, 1);
    assert.equal(changed.length, id === "git/exact-restore" ? 0 : 1);
    assert.ok(
      payload.includes(
        id.startsWith("git/") ? "Accepted Git guidance." : "Accepted path guidance.",
      ),
    );
    if (id.startsWith("git/"))
      assert.equal(payload.includes("New Git guidance."), id !== "git/exact-restore");
    return [
      "Active Skill contains the expected source revision, and the accepted package count and change agree.",
    ];
  }
  if (id.includes("/sync-restore/")) {
    const expected = Number(id.split("/")[1]);
    assert.equal(Object.keys(packages).length, expected);
    assert.equal(changed.length, 0);
    for (const key of Object.keys(packages)) {
      assert.ok(fs.existsSync(path.join(workspace, "agent_extensions", key, "skill.json")));
      assert.ok(
        fs
          .readFileSync(
            path.join(workspace, ".claude/skills", path.basename(key), "SKILL.md"),
            "utf8",
          )
          .includes("Baseline "),
      );
    }
    return [
      "Every locked Skill has a restored manifest and its accepted payload is readable through the active agent projection.",
    ];
  }
  if (args[1] === "new" && args[2] === "bench-authored") {
    const [kind] = args;
    const manifest = changedPaths.find(
      (p) =>
        p.startsWith(kind + "/bench-authored/") && p.endsWith(".json") && p.split("/").length === 3,
    );
    assert.ok(manifest);
    const authored = Schema.decodeUnknownSync(
      Schema.fromJsonString(
        Schema.Struct({ name: Schema.Literal("bench-authored"), owner: Schema.Literal("@acme") }),
      ),
    )(fs.readFileSync(path.join(workspace, manifest), "utf8"));
    return ["Authored manifest names " + authored.owner + "/" + kind + "/" + authored.name + "."];
  }
  if (id === "typed/migrate" || id === "typed/demote" || id === "typed/skills/handoff") {
    const projection =
      id === "typed/migrate"
        ? "AGENTS.md"
        : id === "typed/demote"
          ? "AGENTS.md"
          : "skills-lock.json";
    assert.ok(changedPaths.includes(projection));
    assert.equal(changed.length, 1);
    const expectedName =
      id === "typed/migrate" ? "obsolete" : id === "typed/demote" ? "bench-rules" : "review";
    assert.equal(path.basename(changed[0] ?? ""), expectedName);
    assert.equal(Object.keys(packages).length, id === "typed/migrate" ? 0 : 1);
    return [
      "The expected package identity changed, the final lock has the expected count, and the associated instructions or handoff file changed.",
    ];
  }
  if (id === "local/setup" || id === "local/agents-add") {
    const selected = id === "local/setup" ? "claude-code" : "cursor";
    const config = Schema.decodeUnknownSync(
      Schema.fromJsonString(Schema.Struct({ agents: Schema.Array(Schema.String) })),
    )(fs.readFileSync(path.join(workspace, "axm.json"), "utf8"));
    assert.ok(config.agents.includes(selected));
    if (id === "local/setup")
      assert.ok(fs.existsSync(path.join(workspace, ".claude/skills/axm/SKILL.md")));
    return [
      "Workspace settings include the selected agent, with the bundled Skill readable for initial setup.",
    ];
  }
  if (id === "typed/hooks/configure") {
    assert.ok(changedPaths.includes("axm.json") && changedPaths.includes(".claude/settings.json"));
    assert.ok(fs.readFileSync(path.join(workspace, "axm.json"), "utf8").includes("replacement"));
    return ["Requested Hook configuration is persisted and its native agent settings changed."];
  }
  return [];
}
const exercise = Effect.gen(function* () {
  const revisions = [
    { label: "current", checkout: current, sha: yield* gitRevision(current) },
    ...(base && mode === "timing"
      ? [{ label: "baseline", checkout: base, sha: yield* gitRevision(base) }]
      : []),
  ];
  if (mode !== "smoke")
    for (const revision of revisions) {
      const { stdout: status } = yield* runVerificationCommand(
        ChildProcess.make("git", ["status", "--porcelain"], { cwd: revision.checkout }),
      );
      if (status)
        return yield* fixtureFailure("Measured checkout must be clean: " + revision.label);
    }
  const output = fs.realpathSync(
    fs.mkdtempSync(
      path.join(process.env["AXM_BENCH_OUTPUT_PARENT"] ?? os.tmpdir(), "axm-screen-wall-"),
    ),
  );
  const cache = path.join(output, "transpiler");
  const sandbox = path.join(output, "sample");
  const samples: { id: string; sha: string; round: number; ms: number }[] = [];
  const failures: { id: string; sha: string; round: number; reason: string }[] = [];
  const decode = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        ok: Schema.optional(Schema.Boolean),
        outcome: Schema.optional(Schema.String),
        type: Schema.optional(Schema.String),
      }),
    ),
  );
  const prepare: PrepareInvocation = (fixture, args, options) =>
    Effect.gen(function* () {
      const v = yield* runSource(current, fixture, args, cache, undefined, options ?? {});
      if (
        options?.expectedExitCode === "nonzero"
          ? v.code === 0
          : v.code !== (options?.expectedExitCode ?? 0)
      )
        return yield* fixtureFailure(
          "Preparation failed: " +
            args.join(" ") +
            " " +
            v.stdout.slice(-1000) +
            " " +
            v.stderr.slice(-800),
        );
      return { stdout: v.stdout, stderr: v.stderr, exitCode: v.code };
    });
  console.log("Source CLI screen replay", output);
  jsonFile(path.join(output, "host.json"), {
    screenRevision: report.revision,
    sourceDigest: report.sourceDigest,
    mode,
    rounds,
    revisions: revisions.map((r) => ({ label: r.label, sha: r.sha })),
    os: os.platform(),
    osRelease: os.release(),
    arch: os.arch(),
    processor: os.cpus()[0]?.model,
    bun: (yield* runVerificationCommand(
      ChildProcess.make(process.execPath, ["--version"]),
    )).stdout.trim(),
    boot: "Fresh child for every sample, shared warm Bun transpiler cache, unrestricted host filesystem cache. The timer excludes setup and observation.",
  });
  const fixtures = yield* prepareObservabilityFixtures(
    path.join(output, "templates"),
    prepare,
    "direct",
  );
  const defaults = yield* prepareObservabilityModeFixtures({
    root: path.join(output, "modes"),
    scenarios: fixtures.scenarios,
    commands: report.tree,
    invoke: prepare,
  });
  const inventory = [...fixtures.scenarios, ...defaults];
  const subjects = selected.map((id) => {
    const scenario = inventory.find((s) => s.id === id);
    const row = report.observations.find((r) => r.scenario === id);
    if (!scenario || !row)
      throw new Error(
        "No executable replay and reference row for " +
          id +
          " (use the all-operation timing ledger to identify this gap)",
      );
    return { scenario, row };
  });
  jsonFile(
    path.join(output, "schedule.json"),
    subjects.map(({ scenario: s, row }) => ({
      id: s.id,
      route: s.command,
      args: s.args,
      condition: s.condition,
      screenSeconds: row.durationMs / 1000,
      expectedOutcome: row.outcome,
      expectedExit: row.exitCode,
    })),
  );
  const first = subjects[0];
  if (!first) throw new Error("Empty replay selection");
  for (const revision of revisions)
    yield* runSource(revision.checkout, first.scenario.template, ["--version"], cache);
  const assertions = new Map<string, string>();
  for (let round = 1; round <= rounds; round++)
    for (const [index, { scenario: s, row }] of subjects.entries()) {
      const ordered = [...revisions];
      if ((index + round) % 2 === 0) ordered.reverse();
      for (const revision of ordered) {
        const directory = path.join(output, mode, s.id, revision.label, String(round));
        fs.mkdirSync(directory, { recursive: true });
        const attempt = yield* Effect.result(
          Effect.gen(function* () {
            yield* fixtures.activate(s);
            if (s.activate) yield* s.activate;
            fs.rmSync(sandbox, { recursive: true, force: true });
            const f = copyTemplate(s.template, sandbox);
            if (s.id.endsWith("auth/login"))
              yield* Effect.addFinalizer(() =>
                prepare(f, ["logout"], s).pipe(Effect.asVoid, Effect.orDie),
              );
            if (s.prepare) yield* s.prepare(f, prepare);
            if (s.external) yield* s.external.reset;
            const before = state(f.workspace, f.home);
            const trace =
              mode === "trace"
                ? { receipt: path.join(directory, "receipt.json"), revision: revision.sha }
                : undefined;
            s.registry?.reset(Boolean(trace));
            const startedAtMillis = yield* Clock.currentTimeMillis;
            const v = yield* runSource(revision.checkout, f, s.args, cache, trace, s);
            const endedAtMillis = yield* Clock.currentTimeMillis;
            const network = trace ? s.registry?.metrics() : undefined;
            s.registry?.reset(false);
            fs.writeFileSync(path.join(directory, "stdout"), v.stdout);
            fs.writeFileSync(path.join(directory, "stderr"), v.stderr);
            if (v.code !== row.exitCode)
              throw new Error(
                "Exit " + v.code + " expected " + row.exitCode + " " + v.stdout.slice(-900),
              );
            const wire = s.json === false ? undefined : decode(v.stdout);
            // The route report records an envelope's outcome, or its type when it has none.
            const outcome = wire?.outcome ?? wire?.type;
            if (wire && (outcome !== row.outcome || wire.ok !== row.ok))
              throw new Error("Outcome differs from route evidence: " + JSON.stringify(wire));
            const verification = s.verify
              ? yield* s.verify({
                  fixture: f,
                  phase: "timing",
                  artifacts: directory,
                  stdout: v.stdout,
                  stderr: v.stderr,
                  startedAtMillis,
                  endedAtMillis,
                })
              : undefined;
            const after = state(f.workspace, f.home);
            const changedPackages = [
              ...new Set([...Object.keys(before.packageState), ...Object.keys(after.packageState)]),
            ]
              .filter((id) => before.packageState[id] !== after.packageState[id])
              .sort();
            const beforePaths = new Map(before.entries.map((e) => [e.path, JSON.stringify(e)]));
            const afterPaths = new Map(after.entries.map((e) => [e.path, JSON.stringify(e)]));
            const changedPaths = [...new Set([...beforePaths.keys(), ...afterPaths.keys()])]
              .filter((p) => beforePaths.get(p) !== afterPaths.get(p))
              .sort();
            if (s.preserveState && before.workspace !== after.workspace)
              throw new Error("Read-only fixture changed workspace");
            if (row.outcome === "applied" && !changedPaths.length && !s.external)
              throw new Error("Expected an observable mutation but no workspace path changed");
            const semantic = JSON.stringify({
              inputs: before.inputs,
              archives: before.archives,
              packagesBefore: before.packageState,
              packagesAfter: after.packageState,
              outcome: outcome ?? null,
            });
            if (assertions.has(s.id) && assertions.get(s.id) !== semantic)
              throw new Error(
                "Selected starting inputs or resulting accepted packages differ across runs",
              );
            assertions.set(s.id, semantic);
            const result = { id: s.id, sha: revision.sha, round, ms: v.ms };
            const accounting = trace ? yield* readTimingTrace(trace.receipt, v.ms) : undefined;
            jsonFile(path.join(directory, "result.json"), {
              ...result,
              outcome: outcome ?? null,
              exit: v.code,
              before: before.inputs,
              archives: before.archives,
              beforePackages: before.packageState,
              afterPackages: after.packageState,
              changedPackages,
              changedPaths,
              assertions: [
                ...(verification?.assertions ?? []),
                ...verifyReplayMaterial(
                  s.id,
                  s.args,
                  f.workspace,
                  changedPackages,
                  after.packageState,
                  changedPaths,
                ),
              ],
              network,
              accounting,
            });
            if (trace)
              fs.appendFileSync(
                path.join(output, "traces.jsonl"),
                JSON.stringify({ ...result, network, accounting }) + "\n",
              );
            else {
              samples.push(result);
              fs.appendFileSync(path.join(output, "samples.jsonl"), JSON.stringify(result) + "\n");
            }
            console.log(mode, s.id, revision.label, round, v.ms.toFixed(1), "ms");
          }).pipe(Effect.scoped, Effect.sandbox),
        );
        if (attempt._tag === "Failure") {
          s.registry?.reset(false);
          if (Cause.hasInterrupts(attempt.failure)) return yield* Effect.failCause(attempt.failure);
          const reason = Cause.pretty(attempt.failure);
          failures.push({ id: s.id, sha: revision.sha, round, reason });
          console.error("Failed replay", s.id, reason);
        }
      }
    }
  const summary = revisions.flatMap((r) =>
    subjects.flatMap(({ scenario: s }) => {
      const observed = samples.filter((v) => v.id === s.id && v.sha === r.sha).map((v) => v.ms);
      return observed.length
        ? [
            {
              id: s.id,
              sha: r.sha,
              n: observed.length,
              medianMs: median(observed),
              minMs: Math.min(...observed),
              maxMs: Math.max(...observed),
            },
          ]
        : [];
    }),
  );
  jsonFile(path.join(output, "summary.json"), summary);
  jsonFile(path.join(output, "failures.json"), failures);
  for (const r of revisions)
    if ((yield* gitRevision(r.checkout)) !== r.sha) throw new Error("Revision moved during replay");
  if (failures.length)
    throw new Error(failures.length + " fixture replays failed. Partial results are at " + output);
  jsonFile(path.join(output, "complete.json"), {
    mode,
    scenarios: subjects.length,
    samples: samples.length,
  });
});
NodeRuntime.runMain(
  Effect.scoped(exercise).pipe(Effect.provide([NodeServices.layer, FetchHttpClient.layer])),
);
