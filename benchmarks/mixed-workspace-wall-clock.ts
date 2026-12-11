/** Start-to-exit latency in settled mixed workspaces. All fixture preparation and outcome checks run outside the child. */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import { resolveAxmCacheRootPure } from "@agentxm/host-primitives";
import { startMixedWorkspaceFixture, type MixedRelease } from "./mixed-workspace-fixture.js";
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
const delay = Number(process.env["AXM_BENCH_ARCHIVE_DELAY_MS"] ?? "25");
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
const revisions = [
  { label: "current", checkout: candidate, sha: gitRevision(candidate) },
  ...(base ? [{ label: "baseline", checkout: base, sha: gitRevision(base) }] : []),
];
if (mode !== "smoke")
  for (const r of revisions) {
    const status = execFileSync("git", ["status", "--porcelain"], {
      cwd: r.checkout,
      encoding: "utf8",
    });
    if (status) throw new Error("Timed source checkout must be clean: " + r.label);
  }
const transpiler = path.join(output, "transpiler");
const sample = {
  workspace: path.join(output, "sample", "workspace"),
  home: path.join(output, "sample", "home"),
};
const templates = path.join(output, "templates");
const registryRoot = path.join(output, "fixtures");
const host = {
  os: os.platform(),
  arch: os.arch(),
  osRelease: os.release(),
  processor: os.cpus()[0]?.model,
  bun: execFileSync(process.execPath, ["--version"], { encoding: "utf8" }).trim(),
  mode,
  rounds,
  archiveBodyDelayMs: delay,
  revisions: revisions.map(({ label, sha }) => ({ label, sha })),
  boot: "new Bun process; same prewarmed transpiler cache; host filesystem cache unrestricted",
};
jsonFile(path.join(output, "host.json"), host);
console.log("Mixed workspace campaign directory", output);
function copy(from: string, to: string) {
  fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
}
function emptySample() {
  fs.rmSync(path.dirname(sample.workspace), { recursive: true, force: true });
  fs.mkdirSync(sample.workspace, { recursive: true });
  fs.mkdirSync(sample.home, { recursive: true });
}
const prepare = Effect.fnUntraced(function* (args: readonly string[]) {
  const result = yield* runSource(candidate, sample, args, transpiler);
  if (result.code !== 0)
    throw new Error(
      "Fixture setup failed for " +
        args.join(" ") +
        "\n" +
        result.stdout.slice(0, 8000) +
        "\n" +
        result.stderr.slice(-1500),
    );
});
const archiveCache = () =>
  path.join(
    resolveAxmCacheRootPure(path.join, process.platform, sample.home, { axmUserHome: sample.home }),
    "archives",
  );

/** Seed exact bytes in AXM's content-addressed archive directory; the timed CLI still checks them. */
function warmArchives(f: MixedFixture, size: number, release: MixedRelease) {
  const folder = archiveCache();
  fs.mkdirSync(folder, { recursive: true });
  for (const { fqn } of f.manifest.packages) {
    const source = path.join(registryRoot, "registry-" + size, "extensions", fqn);
    const versions = f.changedByRelease[release].includes(fqn)
      ? [f.manifest.accepted, f.releaseVersion(release)]
      : [f.manifest.accepted];
    for (const version of versions) {
      const file = path.join(source, version + ".zip");
      const bytes = fs.readFileSync(file);
      const target = path.join(
        folder,
        createHash("sha512").update(bytes).digest("base64url") + ".zip",
      );
      if (!fs.existsSync(target)) fs.writeFileSync(target, bytes);
    }
  }
}

async function resetForTrial(f: MixedFixture, size: number, s: Scenario) {
  emptySample();
  const seed = path.join(templates, String(size));
  copy(path.join(seed, "workspace"), sample.workspace);
  copy(path.join(seed, "home"), sample.home);
  f.selectRelease("current");
  if (s.start === "disabled" && s.subject) await Effect.runPromise(prepare(["disable", s.subject]));
  if (s.start === "missing-projection")
    fs.unlinkSync(
      path.join(sample.workspace, ".claude/skills", path.basename(f.actionTarget.skills)),
    );
  f.selectRelease(s.release ?? "current");
  if (s.start === "warm-restore" || s.start === "cold-restore") {
    // Keep only the declarations and accepted lock in a fresh workspace. This also removes
    // native settings, symlinks and ownership receipts, as in a new repository clone.
    for (const name of fs.readdirSync(sample.workspace))
      if (name !== "axm.json" && name !== "axm.lock")
        fs.rmSync(path.join(sample.workspace, name), { force: true, recursive: true });
  }
  if (s.start === "cold-restore") fs.rmSync(archiveCache(), { force: true, recursive: true });
  else warmArchives(f, size, s.release ?? "current");
}

async function main() {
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
  try {
    for (const size of sizes) {
      const f = await startMixedWorkspaceFixture(registryRoot, size, delay);
      datasets.set(size, f);
      for (const p of f.manifest.packages) {
        const previous = payloads.get(p.fqn + "@" + f.manifest.accepted);
        if (previous !== undefined && p.sha256 !== previous)
          throw new Error("Payload changed with workspace size: " + p.fqn);
        payloads.set(p.fqn + "@" + f.manifest.accepted, p.sha256);
      }
      emptySample();
      f.writeSettings(sample.workspace);
      await Effect.runPromise(prepare(["sync", "--accept-execution-changes"]));
      await Effect.runPromise(prepare(["update", "--accept-execution-changes"]));
      const state = workspaceState(f, sample.workspace);
      const actual = Object.keys(state.packages).sort();
      if (
        JSON.stringify(actual) !== JSON.stringify([...f.manifest.installed].sort()) ||
        Object.values(state.packages).some((p) => !p.materialized)
      )
        throw new Error("Fixture bootstrap did not realize expected identities");
      const dir = path.join(templates, String(size));
      fs.mkdirSync(dir, { recursive: true });
      copy(sample.workspace, path.join(dir, "workspace"));
      copy(sample.home, path.join(dir, "home"));
      jsonFile(path.join(output, "fixture-" + String(size) + ".json"), f.manifest);
    }
    for (const revision of revisions)
      await Effect.runPromise(runSource(revision.checkout, sample, ["--version"], transpiler));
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
          try {
            await resetForTrial(f, size, s);
            const before = workspaceState(f, sample.workspace);
            const initialStateSha256 = createHash("sha256")
              .update(
                JSON.stringify({
                  before,
                  archiveFiles: fs.existsSync(archiveCache())
                    ? fs
                        .readdirSync(archiveCache())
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
            const child = await Effect.runPromise(
              runSource(revision.checkout, sample, s.args, transpiler, trace),
            );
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
              const accounting = await readTimingTrace(trace.receipt, child.ms);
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
          } catch (cause) {
            f.registry.reset(false);
            if (mode === "smoke") throw cause;
            const failure = {
              size,
              id: s.id,
              sha: revision.sha,
              round,
              message: cause instanceof Error ? cause.message : String(cause),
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
      if (gitRevision(r.checkout) !== r.sha)
        throw new Error("Source revision moved during timing: " + r.label);
    if (failures.length) {
      jsonFile(path.join(output, "failures.json"), failures);
      throw new Error(failures.length + " scenario trials failed; partial measurements retained");
    }
    jsonFile(path.join(output, "complete.json"), {
      mode,
      scenarios: cases.length,
      samples: samples.length,
    });
  } finally {
    for (const f of datasets.values()) await f.registry.close();
  }
}
await main();
