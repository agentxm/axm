import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Cause from "effect/Cause";
import { fixtureFailure } from "./observability-contract.js";
import { startQualityController, campaignProxy } from "./quality-proxy-server.js";
import { readTimingTrace } from "./mixed-workspace-trace.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as FileSystem from "effect/FileSystem";
import * as path from "node:path";
import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { runUnderPtyEffect } from "@agentxm/test-support/pty";
import { resolveBinaryPath } from "@agentxm/test-support/distribution-targets";
import { controlNetwork } from "../scripts/registry-network/control.js";
import {
  qualityCases,
  scoreQuality,
  verifyProfile,
  type QualityCase,
  type QualitySample,
} from "./cli-quality-targets.js";
import { startMixedWorkspaceFixture } from "./mixed-workspace-fixture.js";
import {
  scenarios,
  workspaceState,
  verifyOutcome,
  requireCleanProjections,
  type MixedFixture,
} from "./mixed-workspace-scenarios.js";
import { archiveCache, copy, emptySample, resetForTrial } from "./mixed-workspace-reset.js";
import { runMixedCli, gitRevision, jsonFile } from "./mixed-workspace-process.js";

const sha = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const binary = fs.realpathSync(resolveBinaryPath(process.env));
const outputRoot = path.resolve(process.env["AXM_SCORECARD_OUTPUT"] ?? "test-results/cli-quality");
fs.mkdirSync(outputRoot, { recursive: true });
const output = fs.mkdtempSync(path.join(outputRoot, "run-"));
const started = performance.now();
const selected = process.env["AXM_SCORECARD_CASES"]?.split(",");
const inventory = qualityCases();
const cases = inventory.filter(
  (c) => !selected || selected.includes(c.key) || (c.pair && selected.includes(c.pair)),
);
if (!cases.length || selected?.some((id) => !cases.some((c) => c.key === id || c.pair === id)))
  throw new Error("Unknown or empty case selection");
const diagnostic = process.env["AXM_SCORECARD_TRACE"] === "1";
if (diagnostic && (!selected || cases.some((c) => c.scenario === "setup/prompt")))
  throw new Error("Trace a selected noninteractive case");
const networkControl = process.env["AXM_SCORECARD_NETWORK_CONTROL"] === "1";
if (networkControl && (!selected || diagnostic || cases.some((c) => c.profile !== "moderate")))
  throw new Error("Select moderate cases for the untraced baseline network control");
const proxyProfile = networkControl ? "baseline" : "typical";
const rounds = diagnostic ? 1 : 3;
const run = Effect.gen(function* () {
  const fsService = yield* FileSystem.FileSystem;
  const scratch = yield* fsService.realPath(
    yield* fsService.makeTempDirectoryScoped({ prefix: "axm-quality-" }),
  );
  const sample = {
    workspace: path.join(scratch, "trial/workspace"),
    home: path.join(scratch, "trial/home"),
  };
  const registryRoot = path.join(scratch, "registry");
  const actual = new Map<number, MixedFixture>();
  const inputs = new Map<string, string>();
  const releaseBytes = new Map<string, string>();
  const samples: QualitySample[] = [];
  const extra = new Set<string>();
  const controller = cases.some((c) => c.profile === "moderate")
    ? yield* startQualityController
    : undefined;
  const origins = new Map<string, string>();
  const seedKey = (c: QualityCase) =>
    c.size + "-" + (c.profile === "moderate" ? "moderate" : "direct");
  const cli = Effect.fnUntraced(function* (args: readonly string[], receipt?: string) {
    return yield* runMixedCli(
      { binary },
      sample,
      args,
      receipt ? { receipt, revision: yield* gitRevision(".") } : undefined,
    );
  });
  const prepare = Effect.fnUntraced(function* (args: readonly string[]) {
    const child = yield* cli(args);
    if (child.code !== 0)
      return yield* fixtureFailure("Setup failed: " + child.stderr + " " + child.stdout);
  });
  const sources = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        sources: Schema.Array(Schema.Struct({ location: Schema.String })),
      }),
    ),
  );
  function fingerprint(root: string) {
    const digest = createHash("sha256");
    function visit(file: string) {
      const st = fs.lstatSync(file);
      const content = st.isDirectory()
        ? "dir"
        : st.isSymbolicLink()
          ? fs.readlinkSync(file)
          : sha(fs.readFileSync(file));
      digest.update(JSON.stringify([path.relative(root, file), st.mode, content]));
      if (st.isDirectory())
        for (const name of fs.readdirSync(file).sort()) visit(path.join(file, name));
    }
    if (fs.existsSync(root)) visit(root);
    return digest.digest("hex");
  }

  const setup = Effect.gen(function* () {
    for (const c of cases) {
      let f = actual.get(c.size);
      if (!f) {
        f = yield* startMixedWorkspaceFixture(registryRoot, c.size, 0);
        actual.set(c.size, f);
        for (const pkg of f.manifest.packages) {
          const previous = releaseBytes.get(pkg.fqn);
          if (previous && previous !== pkg.sha256)
            return yield* fixtureFailure("Archive mismatch across widths: " + pkg.fqn);
          releaseBytes.set(pkg.fqn, pkg.sha256);
        }
        jsonFile(path.join(output, "fixture-" + c.size + ".json"), f.manifest);
      }
      const key = seedKey(c);
      if (origins.has(key)) continue;
      let origin = f.registry.url;
      if (c.profile === "moderate") {
        if (!controller) return yield* fixtureFailure("Missing proxy controller.");
        const owner = path.join(scratch, key);
        const proxy = yield* campaignProxy(controller, owner, origin, proxyProfile);
        if (!proxy.registryOrigin || proxy.profile !== proxyProfile)
          return yield* fixtureFailure("Moderate profile unavailable");
        origin = proxy.registryOrigin;
        jsonFile(path.join(output, "proxy-" + key + ".json"), proxy);
      }
      origins.set(key, origin);
      emptySample(sample);
      f.writeSettings(sample.workspace, origin);
      yield* prepare(["sync", "--accept-execution-changes"]);
      yield* prepare(["update", "--accept-execution-changes"]);
      const seed = path.join(scratch, key);
      copy(sample.workspace, path.join(seed, "workspace"));
      copy(sample.home, path.join(seed, "home"));
    }
  });

  const trial = Effect.fnUntraced(function* (c: QualityCase, round: number) {
    const f = actual.get(c.size);
    if (!f) return yield* fixtureFailure("Missing fixture");
    const key = seedKey(c);
    const origin = origins.get(key);
    const s =
      c.scenario === "setup/prompt"
        ? { id: c.scenario, args: ["init", "--scope", "user"] }
        : scenarios(f).find((row) => row.id === c.scenario);
    if (!s) return yield* fixtureFailure("Unbound quality scenario: " + c.scenario);
    const dir = path.join(output, c.key, String(round));
    fs.mkdirSync(dir, { recursive: true });
    let ms: number | null = null;
    let firstByteMs: number | undefined;
    let failure: QualitySample["status"] = "invalid-fixture";
    const attempt = yield* Effect.result(
      Effect.gen(function* () {
        yield* resetForTrial(sample, path.join(scratch, key), registryRoot, f, c.size, s, prepare);
        const settings = sources(fs.readFileSync(path.join(sample.workspace, "axm.json"), "utf8"));
        const configured = settings.sources.map((source) => source.location);
        if (configured.length !== 1 || configured[0] !== origin)
          return yield* fixtureFailure("Fixture Registry origin mismatch");
        if (c.profile === "moderate") {
          if (!controller) return yield* fixtureFailure("Missing proxy controller.");
          const status = yield* controlNetwork({
            action: "status",
            worktree: path.join(scratch, key),
            api: controller,
          });
          verifyProfile(status, configured[0], new URL(f.registry.url).host, proxyProfile);
        }
        const before = workspaceState(f, sample.workspace);
        const state = sha(
          JSON.stringify([
            fingerprint(sample.workspace),
            fingerprint(archiveCache(sample)),
            before,
          ]),
        );
        if (inputs.has(c.key) && inputs.get(c.key) !== state)
          return yield* fixtureFailure("Starting fixture changed");
        inputs.set(c.key, state);
        failure = "wrong-outcome";
        if (c.scenario === "setup/prompt") {
          const prompt = yield* runUnderPtyEffect({ runtime: "binary", path: binary }, s.args, {
            cwd: sample.workspace,
            env: {
              HOME: sample.home,
              AXM_USER_HOME: sample.home,
              PATH: process.env["PATH"] ?? "",
              CI: "",
              NO_COLOR: "1",
              AXM_TELEMETRY: "0",
              AXM_NO_UPDATE_CHECK: "1",
              TERM: "xterm-256color",
            },
            firstInput: { awaiting: "Select all ", send: " " },
            actions: [{ awaiting: "Clear selection" }, { send: "\u0003" }],
            awaitTimeout: 4000,
            exitTimeout: 3000,
          });
          fs.writeFileSync(path.join(dir, "terminal.txt"), prompt.transcript);
          firstByteMs = prompt.firstByteMs;
          ms = prompt.firstInputMs ?? null;
          if (
            ms === null ||
            !prompt.actions.every((a) => a.matched) ||
            prompt.exitCode !== 0 ||
            prompt.timedOut ||
            !prompt.rawModeRestored ||
            !prompt.transcript.includes("Claude Code") ||
            fingerprint(sample.workspace) !== fingerprint(path.join(scratch, key, "workspace"))
          )
            return yield* fixtureFailure("Picker did not accept input and cancel cleanly");
        } else {
          f.registry.reset(diagnostic);
          const child = yield* cli(s.args, diagnostic ? path.join(dir, "receipt.json") : undefined);
          ms = child.ms;
          fs.writeFileSync(path.join(dir, "stdout"), child.stdout);
          fs.writeFileSync(path.join(dir, "stderr"), child.stderr);
          if (child.code !== 0) return yield* fixtureFailure("CLI exit " + child.code);
          const after = workspaceState(f, sample.workspace, "outcome");
          const outcome = verifyOutcome(f, s, before, after, child.stdout);
          requireCleanProjections(outcome.danglingSkillLinks);
          for (const pkg of outcome.changedPackages) {
            const id = pkg.fqn + "@" + pkg.version;
            if (releaseBytes.has(id) && releaseBytes.get(id) !== pkg.archive)
              return yield* fixtureFailure("Different target bytes for " + id);
            releaseBytes.set(id, pkg.archive);
          }
          jsonFile(path.join(dir, "outcome.json"), outcome);
          if (diagnostic) {
            jsonFile(path.join(dir, "registry.json"), {
              metrics: f.registry.metrics(),
              requests: f.registry.timeline(),
            });
            failure = "invalid-fixture";
            jsonFile(
              path.join(dir, "trace.json"),
              yield* readTimingTrace(path.join(dir, "receipt.json"), child.ms),
            );
          }
        }
      }).pipe(Effect.sandbox),
    );
    if (attempt._tag === "Failure" && Cause.hasInterrupts(attempt.failure))
      return yield* Effect.failCause(attempt.failure);
    const result: QualitySample =
      attempt._tag === "Failure"
        ? { key: c.key, round, ms, status: failure, error: Cause.pretty(attempt.failure) }
        : {
            key: c.key,
            round,
            ms,
            ...(firstByteMs === undefined ? {} : { firstByteMs }),
            status: "valid",
          };
    samples.push(result);
    fs.appendFileSync(
      path.join(output, "samples.jsonl"),
      JSON.stringify({ ...result, initialState: inputs.get(c.key) }) + "\n",
    );
    if (result.status !== "valid") console.error(result);
  });

  function save() {
    const score = scoreQuality(cases, samples, rounds, extra);
    const report = {
      ...score,
      scope: networkControl
        ? "network-control"
        : diagnostic
          ? "diagnostic"
          : selected
            ? "partial"
            : "full",
      wallMs: performance.now() - started,
      timedMs: samples.reduce((sum, s) => sum + (s.ms ?? 0), 0),
      rounds,
      repeatKeys: [...extra],
      samples: samples.length,
    };
    if (networkControl || diagnostic) {
      jsonFile(path.join(output, "observations.json"), {
        scope: networkControl ? "network-control" : "diagnostic",
        proxyProfile,
        wallMs: report.wallMs,
        timedMs: report.timedMs,
        rows: report.rows.map(({ key, n, medianMs, minMs, maxMs, verdict }) => ({
          key,
          n,
          medianMs,
          minMs,
          maxMs,
          outcome: verdict === "miss" || verdict === "pass" ? "valid" : verdict,
        })),
      });
    } else jsonFile(path.join(output, "scorecard.json"), report);
    return report;
  }
  function absoluteScores(score: ReturnType<typeof scoreQuality>) {
    return score.firstOutput ? [...score.rows, score.firstOutput] : score.rows;
  }

  console.log("Scorecard directory", output);
  jsonFile(path.join(output, "host.json"), {
    revision: yield* gitRevision("."),
    binarySha256: sha(fs.readFileSync(binary)),
    binary,
    system: os.release(),
    platform: os.platform(),
    arch: os.arch(),
    cpu: os.cpus()[0]?.model,
    load: os.loadavg(),
    archiveBodyDelayMs: 0,
  });
  yield* Effect.gen(function* () {
    yield* setup;
    for (let round = 1; round <= rounds + 2; round++) {
      const scheduled = cases
        .filter((c) => round <= rounds || extra.has(c.key))
        .sort(
          (a, b) =>
            a.scenario.localeCompare(b.scenario) ||
            a.profile.localeCompare(b.profile) ||
            (round % 2 ? a.size - b.size : b.size - a.size),
        );
      for (const c of scheduled) yield* trial(c, round);
      if (round === rounds && !diagnostic && !networkControl) {
        const score = scoreQuality(cases, samples, rounds);
        for (const row of absoluteScores(score))
          if (row.gapMs !== null && Math.abs(row.gapMs) <= 25) extra.add(row.key);
        for (const row of score.growth)
          if (row.gapMs !== null && Math.abs(row.gapMs) <= 25)
            for (const c of cases.filter((c) => c.pair === row.pair)) extra.add(c.key);
        for (const c of cases)
          if (c.pair && cases.some((other) => other.pair === c.pair && extra.has(other.key)))
            extra.add(c.key);
      }
    }
  }).pipe(
    Effect.ensuring(
      Effect.sync(() => {
        const report = save();
        console.log(
          report.scope,
          report.rows.length,
          "cases,",
          report.growth.length,
          "growth comparisons,",
          report.samples,
          "samples",
        );
        const absolute = absoluteScores(report);
        const failedEvidence = absolute.some(
          (r) => r.verdict === "wrong-outcome" || r.verdict === "incomplete",
        );
        const missedCeiling = [...absolute, ...report.growth].some((r) => r.verdict === "miss");
        if (
          failedEvidence ||
          (!selected && report.growth.some((g) => g.verdict === "incomplete")) ||
          (!diagnostic && !networkControl && missedCeiling)
        )
          process.exitCode = 1;
      }),
    ),
  );
});
NodeRuntime.runMain(
  run.pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])),
);
