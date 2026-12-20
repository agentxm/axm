import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Cause from "effect/Cause";
import { fixtureFailure } from "./observability-contract.js";
/** Start-to-exit latency in settled mixed workspaces. All fixture preparation and outcome checks run outside the child. */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { runVerificationCommand } from "../scripts/verification-process.js";
import { archiveCache, copy, emptySample, resetForTrial } from "./mixed-workspace-reset.js";
import { startMixedWorkspaceFixture } from "./mixed-workspace-fixture.js";
import { gitRevision, jsonFile, median, runSource } from "./mixed-workspace-process.js";
import {
  scenarios,
  verifyOutcome,
  workspaceState,
  type MixedFixture,
  type Scenario,
} from "./mixed-workspace-scenarios.js";
import { readTimingTrace } from "./mixed-workspace-trace.js";

const candidate = fs.realpathSync(process.env["AXM_BENCH_CANDIDATE"] ?? ".");
const basePath = process.env["AXM_BENCH_BASELINE"];
const base = basePath ? fs.realpathSync(basePath) : undefined;
const mode = process.env["AXM_BENCH_MODE"] ?? "timing";
if (!["timing", "trace", "smoke"].includes(mode)) throw new Error("Choose timing, trace or smoke");
const rounds = Number(process.env["AXM_BENCH_ROUNDS"] ?? (mode === "timing" ? "3" : "1"));
const delay = Number(process.env["AXM_BENCH_ARCHIVE_DELAY_MS"] ?? "0");
if (!Number.isSafeInteger(rounds) || rounds < 1 || !Number.isFinite(delay) || delay < 0)
  throw new Error("Invalid campaign parameters");
const output = fs.realpathSync(
  fs.mkdtempSync(
    path.join(process.env["AXM_BENCH_OUTPUT_PARENT"] ?? os.tmpdir(), "axm-mixed-wall-"),
  ),
);
const selected = process.env["AXM_BENCH_SCENARIOS"]?.split(",");
const sizes = ([25, 50] as const).filter(
  (size) => !process.env["AXM_BENCH_SIZE"] || String(size) === process.env["AXM_BENCH_SIZE"],
);
if (!sizes.length) throw new Error("Unknown fixture size");
const transpiler = path.join(output, "transpiler");
const sample = {
  workspace: path.join(output, "sample", "workspace"),
  home: path.join(output, "sample", "home"),
};
const templates = path.join(output, "templates");
const registryRoot = path.join(output, "fixtures");
const prepare = Effect.fnUntraced(function* (args: readonly string[]) {
  const result = yield* runSource(candidate, sample, args, transpiler);
  if (result.code !== 0)
    return yield* fixtureFailure(
      "Fixture setup failed for " +
        args.join(" ") +
        "\n" +
        result.stdout.slice(0, 8000) +
        "\n" +
        result.stderr.slice(-1500),
    );
});
const main = Effect.gen(function* () {
  const revisions = [
    { label: "current", checkout: candidate, sha: yield* gitRevision(candidate) },
    ...(base ? [{ label: "baseline", checkout: base, sha: yield* gitRevision(base) }] : []),
  ];
  if (mode !== "smoke")
    for (const r of revisions) {
      const { stdout: status } = yield* runVerificationCommand(
        ChildProcess.make("git", ["status", "--porcelain"], { cwd: r.checkout }),
      );
      if (status) return yield* fixtureFailure("Timed source checkout must be clean: " + r.label);
    }
  const host = {
    os: os.platform(),
    arch: os.arch(),
    osRelease: os.release(),
    processor: os.cpus()[0]?.model,
    bun: (yield* runVerificationCommand(
      ChildProcess.make(process.execPath, ["--version"]),
    )).stdout.trim(),
    mode,
    rounds,
    archiveBodyDelayMs: delay,
    revisions: revisions.map(({ label, sha }) => ({ label, sha })),
    boot: "new Bun process; same prewarmed transpiler cache; host filesystem cache unrestricted",
  };
  jsonFile(path.join(output, "host.json"), host);
  console.log("Mixed workspace campaign directory", output);
  const datasets = new Map<number, MixedFixture>();
  type Outcome = ReturnType<typeof verifyOutcome>;
  const initialStates = new Map<string, string>();
  const outcomes = new Map<string, string>();
  const failures: { size: number; id: string; sha: string; round: number; message: string }[] = [];
  const payloads = new Map<string, string>();
  const samples: {
    size: number;
    id: string;
    sha: string;
    round: number;
    ms: number;
    outcome: Outcome;
    initialStateSha256: string;
  }[] = [];
  for (const size of sizes) {
    const f = yield* startMixedWorkspaceFixture(registryRoot, size, delay);
    datasets.set(size, f);
    for (const p of f.manifest.packages) {
      const previous = payloads.get(p.fqn + "@" + f.manifest.accepted);
      if (previous !== undefined && p.sha256 !== previous)
        throw new Error("Payload changed with workspace size: " + p.fqn);
      payloads.set(p.fqn + "@" + f.manifest.accepted, p.sha256);
    }
    emptySample(sample);
    f.writeSettings(sample.workspace);
    yield* prepare(["sync", "--accept-execution-changes"]);
    yield* prepare(["update", "--accept-execution-changes"]);
    const state = workspaceState(f, sample.workspace);
    const actual = Object.keys(state.packages).sort();
    if (
      JSON.stringify(actual) !== JSON.stringify([...f.manifest.installed].sort()) ||
      Object.values(state.packages).some((p) => !p.materialized)
    )
      return yield* fixtureFailure("Fixture bootstrap did not realize expected identities");
    const dir = path.join(templates, String(size));
    fs.mkdirSync(dir, { recursive: true });
    copy(sample.workspace, path.join(dir, "workspace"));
    copy(sample.home, path.join(dir, "home"));
    jsonFile(path.join(output, "fixture-" + String(size) + ".json"), f.manifest);
  }
  for (const revision of revisions)
    yield* runSource(revision.checkout, sample, ["--version"], transpiler);
  const cases: { size: 25 | 50; fixture: MixedFixture; scenario: Scenario }[] = [];
  for (const size of sizes) {
    const f = datasets.get(size);
    if (!f) throw new Error("Fixture disappeared");
    for (const scenario of scenarios(f))
      if (
        (mode !== "trace" || scenario.id !== "startup") &&
        (!selected || selected.includes(scenario.id))
      )
        cases.push({ size, fixture: f, scenario });
  }
  if (selected?.some((id) => !cases.some((c) => c.scenario.id === id)) || !cases.length)
    throw new Error("Unknown or empty scenario selection");
  cases.sort((a, b) => a.scenario.id.localeCompare(b.scenario.id) || a.size - b.size);
  jsonFile(
    path.join(output, "schedule.json"),
    cases.map(({ size, scenario }) => ({ size, ...scenario })),
  );
  for (let round = 1; round <= rounds; round++) {
    const roundCases = [...cases].sort(
      (a, b) =>
        a.scenario.id.localeCompare(b.scenario.id) ||
        (round % 2 ? a.size - b.size : b.size - a.size),
    );
    for (const { size, fixture: f, scenario: s } of roundCases) {
      const index = cases.findIndex((c) => c.size === size && c.scenario.id === s.id);
      const ordered = s.paired && mode === "timing" ? [...revisions] : revisions.slice(0, 1);
      if ((round + index) % 2 === 0) ordered.reverse();
      for (const revision of ordered) {
        const dir = path.join(output, mode, String(size), s.id, revision.label, String(round));
        fs.mkdirSync(dir, { recursive: true });
        const attempt = yield* Effect.result(
          Effect.gen(function* () {
            yield* resetForTrial(
              sample,
              path.join(templates, String(size)),
              registryRoot,
              f,
              size,
              s,
              prepare,
            );
            const before = workspaceState(f, sample.workspace);
            const initialStateSha256 = createHash("sha256")
              .update(
                JSON.stringify({
                  before,
                  archiveFiles: fs.existsSync(archiveCache(sample))
                    ? fs
                        .readdirSync(archiveCache(sample))
                        .filter((n) => n.endsWith(".zip"))
                        .sort()
                    : [],
                }),
              )
              .digest("hex");
            const stateKey = size + "/" + s.id;
            // Targeted and unscoped discovery of one release share exactly the same accepted
            // inputs and archive-cache contents at each width and on both source revisions.
            const startKey = s.release ? size + "/release/" + s.release : stateKey;
            const priorState = initialStates.get(startKey);
            if (priorState !== undefined && priorState !== initialStateSha256)
              throw new Error("Trials differ in starting state: " + startKey);
            initialStates.set(startKey, initialStateSha256);
            const trace =
              mode === "trace"
                ? { receipt: path.join(dir, "receipt.json"), revision: revision.sha }
                : undefined;
            f.registry.reset(mode === "trace");
            const child = yield* runSource(revision.checkout, sample, s.args, transpiler, trace);
            const network = f.registry.metrics();
            f.registry.reset(false);
            fs.writeFileSync(path.join(dir, "stdout"), child.stdout);
            fs.writeFileSync(path.join(dir, "stderr"), child.stderr);
            if (child.code !== 0)
              throw new Error(
                s.id +
                  " exited " +
                  child.code +
                  " at " +
                  dir +
                  "\n" +
                  child.stdout.slice(0, 6000) +
                  "\n" +
                  child.stderr.slice(-1500),
              );
            const after = workspaceState(f, sample.workspace, "outcome");
            const outcome = verifyOutcome(f, s, before, after, child.stdout);
            for (const pkg of outcome.changedPackages) {
              const identity = pkg.fqn + "@" + pkg.version;
              const previous = payloads.get(identity);
              if (previous !== undefined && previous !== pkg.archive)
                throw new Error("Paired updates accepted different archive bytes: " + identity);
              payloads.set(identity, pkg.archive);
            }
            const semantic = createHash("sha256").update(JSON.stringify(outcome)).digest("hex");
            if (outcomes.has(stateKey) && outcomes.get(stateKey) !== semantic)
              throw new Error("Trials produced different outcomes: " + stateKey);
            outcomes.set(stateKey, semantic);
            const result = {
              size,
              id: s.id,
              sha: revision.sha,
              round,
              ms: child.ms,
              argv: child.argv,
              outcome,
              initialStateSha256,
            };
            if (trace) {
              if (
                (s.start === "cold-restore" && network?.archiveBodies !== size) ||
                (s.start !== "cold-restore" && network?.archiveBodies !== 0)
              )
                throw new Error(
                  "Unexpected archive transfer count for " + s.id + ": " + JSON.stringify(network),
                );
              const accounting = yield* readTimingTrace(trace.receipt, child.ms);
              jsonFile(path.join(dir, "accounting.json"), { ...result, accounting, network });
              fs.appendFileSync(
                path.join(output, "traces.jsonl"),
                JSON.stringify({ ...result, accounting, network }) + "\n",
              );
            } else {
              samples.push(result);
              fs.appendFileSync(path.join(output, "samples.jsonl"), JSON.stringify(result) + "\n");
            }
            console.log(
              mode,
              size,
              s.id,
              revision.label,
              round,
              child.ms.toFixed(1),
              "ms",
              outcome.outcome,
            );
          }).pipe(Effect.sandbox),
        );
        if (attempt._tag === "Failure") {
          const cause = attempt.failure;
          f.registry.reset(false);
          if (mode === "smoke" || Cause.hasInterrupts(cause)) return yield* Effect.failCause(cause);
          const failure = {
            size,
            id: s.id,
            sha: revision.sha,
            round,
            message: Cause.pretty(cause),
          };
          failures.push(failure);
          jsonFile(path.join(dir, "failure.json"), failure);
          console.error("Failed scenario", size, s.id, revision.label, round, failure.message);
        }
      }
    }
  }
  const grouped = new Map<string, typeof samples>();
  for (const s of samples) {
    const key = [s.sha, s.size, s.id].join(" ");
    const group = grouped.get(key) ?? [];
    group.push(s);
    grouped.set(key, group);
  }
  jsonFile(
    path.join(output, "summary.json"),
    [...grouped.values()].map((rows) => {
      const first = rows[0];
      if (!first) throw new Error("Missing sample");
      const values = rows.map((s) => s.ms);
      return {
        size: first.size,
        id: first.id,
        sha: first.sha,
        n: values.length,
        medianMs: median(values),
        minMs: Math.min(...values),
        maxMs: Math.max(...values),
        outcome: first.outcome,
      };
    }),
  );
  for (const r of revisions)
    if ((yield* gitRevision(r.checkout)) !== r.sha)
      return yield* fixtureFailure("Source revision moved during timing: " + r.label);
  if (failures.length) {
    jsonFile(path.join(output, "failures.json"), failures);
    return yield* fixtureFailure(
      failures.length + " scenario trials failed; partial measurements retained",
    );
  }
  jsonFile(path.join(output, "complete.json"), {
    mode,
    scenarios: cases.length,
    samples: samples.length,
  });
});
NodeRuntime.runMain(main.pipe(Effect.scoped, Effect.provide(NodeServices.layer)));
