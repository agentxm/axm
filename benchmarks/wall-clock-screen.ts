/** Join the executable route campaign to clean process timetables without treating a shared operation as the same benchmark. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { singleChangeDiscoveryIds } from "./mixed-workspace-scenarios.js";
import { jsonFile } from "./mixed-workspace-process.js";

const reportSchema = Schema.Struct({
  revision: Schema.String,
  sourceDigest: Schema.String,
  complete: Schema.Boolean,
  fullCampaign: Schema.Boolean,
  expectedScenarios: Schema.Array(Schema.String),
  argumentInputs: Schema.Array(
    Schema.Struct({
      route: Schema.String,
      argument: Schema.String,
      scenarios: Schema.Array(Schema.String),
    }),
  ),
  globalInputs: Schema.Array(
    Schema.Struct({ flag: Schema.String, scenarios: Schema.Array(Schema.String) }),
  ),
  tree: Schema.Array(
    Schema.Struct({
      command: Schema.String,
      preview: Schema.Boolean,
      group: Schema.Boolean,
      fix: Schema.Boolean,
    }),
  ),
  declaredCoverage: Schema.Array(
    Schema.Struct({
      command: Schema.String,
      variant: Schema.String,
      scenarios: Schema.Array(Schema.String),
    }),
  ),
  flagInputs: Schema.Array(
    Schema.Struct({
      route: Schema.String,
      flag: Schema.String,
      scenarios: Schema.Array(Schema.String),
    }),
  ),
  observations: Schema.Array(
    Schema.Struct({
      scenario: Schema.String,
      route: Schema.String,
      durationMs: Schema.Number,
      exitCode: Schema.Number,
      mode: Schema.optional(Schema.String),
      ok: Schema.optional(Schema.Boolean),
      outcome: Schema.optional(Schema.String),
      args: Schema.Array(Schema.String),
    }),
  ),
});
export function readRouteReport(file: string) {
  const report = Schema.decodeUnknownSync(Schema.fromJsonString(reportSchema))(
    fs.readFileSync(file, "utf8"),
  );
  if (!report.complete || !report.fullCampaign) throw new Error("Use a complete full-CLI campaign");
  if (report.observations.length !== report.expectedScenarios.length)
    throw new Error("Missing completed scenario outcomes");
  return report;
}

type Row = ReturnType<typeof readRouteReport>["observations"][number];

// These near-threshold cases cover source dispatch, native projection, authoring, and a diagnostic
// absent from the mixed Registry scenarios. Re-evaluate the threshold on each complete screen.
const extra = [
  "git/update",
  "git/cold-sync",
  "git/exact-restore",
  "path/cold-sync",
  "typed/migrate",
  "typed/demote",
  "typed/mcps/install",
  "typed/rules/install",
  "typed/rules/new",
  "typed/subagents/new",
  "typed/mcps/new",
  "authoring/skills-new",
  "typed/skills/handoff",
  "typed/hooks/configure",
  "installed/adopt-disabled",
  "installed/adopt-enabled",
  "installed/adopt-enabled-native-refusal",
  "local/agents-add",
  "local/setup",
  "auth/login",
];
export function supplementalCases(reports: readonly ReturnType<typeof readRouteReport>[]) {
  const ids = new Set(extra);
  for (const report of reports)
    for (const row of report.observations) {
      if (row.durationMs >= 2000) ids.add(row.scenario);
    }
  return ids;
}

function purpose(row: Row) {
  const id = row.scenario;
  if (id === "startup/missing-cancelled")
    return "intentional cancellation of a delayed release body";
  if (id === "startup/stale-http-failure" || id === "startup/stale-invalid-version")
    return "simulated unsuccessful version check";
  if (id.startsWith("startup/")) return "controlled startup release check";
  if (id === "selection/check-lint") return "completed query reporting lint findings";
  if (id.startsWith("maintenance/")) return "controlled package-manager upgrade";
  if (id === "local/diagnostics-show" || id === "local/diagnostics-export")
    return "review of a retained failure";
  if (id.endsWith("auth/login")) return "simulated approved device flow with polling";
  if (id.endsWith("/slow")) return "slow-profile fixture with the direct loopback archive delay";
  if (row.exitCode !== 0 && row.outcome !== "previewed" && row.outcome !== "completed")
    return "expected refusal or invalid request";
  if (row.mode === "preview" || id.startsWith("preview/")) return "preview";
  if (id.startsWith("group/") || id === "selection/bare-root") return "command information";
  return "ordinary";
}

function mixed(row: Row): string[] {
  const id = row.scenario;
  if (id === "group/version-output") return ["startup"];
  if (id === "controls/list-ordinary") return ["list"];
  if (id === "controls/mcp-install-workspace") return ["install/mcps"];
  if (id === "controls/mcp-update-workspace") return ["update/targeted-mcps"];
  if (id === "preview/sync") return ["sync/preview"];
  if (
    id.startsWith("preview/") ||
    id.startsWith("selection/") ||
    id.startsWith("controls/") ||
    id.startsWith("membership/") ||
    id.startsWith("startup/")
  )
    return [];
  if (id.startsWith("registry/")) {
    if (id.includes("/list/")) return ["list"];
    if (id.endsWith("/already-current")) return ["update/current"];
    if (id.includes("/update/")) return singleChangeDiscoveryIds;
    if (id.includes("/sync-noop/")) return ["sync/settled"];
    if (id.includes("/sync-restore/"))
      return [id.includes("/cold/") ? "sync/restore-cold" : "sync/restore-warm"];
    if (id.includes("/install/")) return ["install/skills"];
  }
  const [kind, verb] = row.route.split(" ");
  if (
    verb &&
    ["skills", "mcps", "subagents", "rules", "hooks", "knowledge", "packs"].includes(kind ?? "")
  ) {
    if (verb === "list") return ["list"];
    if (["install", "uninstall", "enable", "disable", "show"].includes(verb))
      return [verb + "/" + kind];
    if (verb === "update")
      return [kind === "skills" ? "update/targeted" : "update/targeted-" + kind];
  }
  if (id.startsWith("installed/") && ["show", "uninstall", "enable", "disable"].includes(row.route))
    return [row.route + "/skills"];
  return [];
}

const samplesSchema = Schema.Array(
  Schema.Struct({
    id: Schema.String,
    sha: Schema.String,
    n: Schema.Number,
    medianMs: Schema.Number,
    minMs: Schema.Number,
    maxMs: Schema.Number,
    size: Schema.optional(Schema.Number),
  }),
);
function readSummary(file: string | undefined) {
  return file
    ? Schema.decodeUnknownSync(Schema.fromJsonString(samplesSchema))(fs.readFileSync(file, "utf8"))
    : [];
}
export function writeScreen() {
  const file = process.env["AXM_BENCH_ROUTE_REPORT"];
  if (!file) throw new Error("Set AXM_BENCH_ROUTE_REPORT to the full campaign report.json");
  const report = readRouteReport(file);
  const comparison = process.env["AXM_BENCH_COMPARISON_SCREEN"];
  const chosen = supplementalCases(comparison ? [report, readRouteReport(comparison)] : [report]);
  const mixedSamples = readSummary(process.env["AXM_BENCH_MIXED_SUMMARY"]);
  const replaySamples = readSummary(process.env["AXM_BENCH_REPLAY_SUMMARY"]);
  // For a private review, supply matching live workflow IDs from its separate summary.
  // The output retains only aggregate seconds and sample counts.
  const liveSamples = readSummary(process.env["AXM_BENCH_LIVE_SUMMARY"]);
  const revision = process.env["AXM_BENCH_TIMED_REVISION"];
  if ((mixedSamples.length || replaySamples.length || liveSamples.length) && !revision)
    throw new Error("Name the timed SHA to distinguish historical baselines");
  const summary = (values: typeof mixedSamples, ids: readonly string[]) =>
    values
      .filter((v) => v.sha === revision && ids.includes(v.id))
      .map(
        (v) =>
          (v.size ?? "screen") +
          " " +
          v.id +
          " n=" +
          v.n +
          " " +
          (v.medianMs / 1000).toFixed(4) +
          " [" +
          (v.minMs / 1000).toFixed(4) +
          "," +
          (v.maxMs / 1000).toFixed(4) +
          "]",
      )
      .join(" | ");
  const output = process.env["AXM_BENCH_SCREEN_OUTPUT"] ?? "test-results/wall-clock-screen";
  fs.mkdirSync(output, { recursive: true });
  const header = [
    "spelling",
    "registered_mode",
    "fixture",
    "argv",
    "purpose",
    "outcome",
    "exit",
    "instrumented_seconds",
    "evidence",
    "replay_selected",
    "exact_replay_seconds",
    "shared_mixed_cases",
    "workflow_relationship",
    "shared_mixed_seconds",
    "flags_without_named_instrumented_scenario",
    "live_workflow_seconds",
  ];
  const rows: Record<string, string>[] = [];
  const entries = report.declaredCoverage.map((entry) => ({
    ...entry,
    scenarios: [...entry.scenarios],
  }));
  const named = new Set(entries.flatMap((entry) => entry.scenarios));
  for (const row of report.observations) {
    if (named.has(row.scenario)) continue;
    // The CLI coverage owner records successful semantic surfaces. Expected nonzero
    // fixtures are still independent process outcomes in the timing ledger.
    const variant = row.args.includes("--preview")
      ? "preview"
      : row.args.includes("--fix")
        ? "fix"
        : "default";
    const entry = entries.find((entry) => entry.command === row.route && entry.variant === variant);
    if (!entry) throw new Error("Observed unregistered CLI mode: " + row.scenario);
    entry.scenarios.push(row.scenario);
  }
  for (const entry of entries) {
    const route = entry.command || "(root)";
    const flags = report.flagInputs
      .filter((f) => f.route === entry.command && !f.scenarios.length)
      .map((f) => "--" + f.flag)
      .join(" ");
    const definition = {
      spelling: route,
      registered_mode: entry.variant,
      flags_without_named_instrumented_scenario: flags,
    };
    if (!entry.scenarios.length) rows.push({ ...definition, evidence: "coverage gap" });
    for (const id of entry.scenarios) {
      const row = report.observations.find((r) => r.scenario === id && r.route === entry.command);
      if (!row) {
        rows.push({ ...definition, fixture: id, evidence: "coverage gap" });
        continue;
      }
      const ids = mixed(row);
      const exact = summary(replaySamples, [id]);
      // Preserve workload distinctions whenever the nearest mixed row performs different work.
      const relationship =
        id === "preview/sync"
          ? "same preview spelling, cold restoration in screen versus settled projection in mixed"
          : ids === singleChangeDiscoveryIds
            ? "Unscoped update of a Skill in the screen; mixed rows exercise one change of each kind"
            : row.outcome === "no-op" &&
                (row.route.endsWith(" install") || row.route.endsWith(" update"))
              ? "already satisfied in screen versus a change in mixed"
              : row.route.endsWith(" list")
                ? "type-filtered list in screen versus whole workspace in mixed"
                : "";
      const shared = summary(mixedSamples, ids);
      const live = summary(liveSamples, ids);
      const evidence =
        [
          ...(exact ? ["controlled exact fixture"] : []),
          ...(shared
            ? [relationship ? "controlled related command" : "controlled shared workflow"]
            : []),
          ...(live ? [relationship ? "live related command" : "live shared workflow"] : []),
        ].join(" + ") || "instrumented only";
      rows.push({
        ...definition,
        fixture: id,
        argv: JSON.stringify(row.args),
        purpose: purpose(row),
        outcome: row.outcome ?? "",
        exit: String(row.exitCode),
        instrumented_seconds: (row.durationMs / 1000).toFixed(4),
        evidence,
        replay_selected: chosen.has(id) ? "yes" : "",
        exact_replay_seconds: exact,
        shared_mixed_cases: ids.join(" | "),
        workflow_relationship: relationship,
        shared_mixed_seconds: shared,
        live_workflow_seconds: live,
      });
    }
  }
  const indexed = new Set(rows.map((r) => r["fixture"]));
  if (
    report.observations.some((r) => !indexed.has(r.scenario)) ||
    report.tree.some((t) => !rows.some((r) => r["spelling"] === (t.command || "(root)")))
  )
    throw new Error("A screened spelling or fixture is missing from the ledger");
  const csv = (v: string) => '"' + v.replaceAll('"', '""') + '"';
  fs.writeFileSync(
    path.join(output, "coverage.csv"),
    [header, ...rows.map((row) => header.map((key) => row[key] ?? ""))]
      .map((r) => r.map(csv).join(","))
      .join("\n") + "\n",
  );
  jsonFile(path.join(output, "inventory.json"), {
    screenRevision: report.revision,
    sourceDigest: report.sourceDigest,
    timedRevision: revision ?? null,
    replayThresholdSeconds: 2,
    uniqueSpellings: report.tree.length,
    registeredModes: report.declaredCoverage.length,
    instrumentedFixtures: report.observations.length,
    screenedRows: rows.length,
    selected: [...chosen].sort(),
    flagsWithoutNamedScreen: report.flagInputs
      .filter((input) => !input.scenarios.length)
      .map((input) => ({ command: input.route, flag: input.flag })),
    argumentsWithoutNamedScreen: report.argumentInputs
      .filter((input) => !input.scenarios.length)
      .map((input) => ({ command: input.route, argument: input.argument })),
    globalFlagsWithoutNamedScreen: report.globalInputs
      .filter((input) => !input.scenarios.length)
      .map((input) => input.flag),
    coverageGaps: rows.filter((r) => r["evidence"] === "coverage gap").length,
  });
  console.log(
    "Full CLI timing coverage",
    output,
    report.tree.length,
    "spellings",
    report.observations.length,
    "fixtures",
  );
}
if (import.meta.main) writeScreen();
