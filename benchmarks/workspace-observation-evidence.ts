import {
  retirementChallengeStages,
  retirementVariant,
  validRetirementVariant,
} from "./workspace-observation-retirements.js";
import { FirstWorkContext } from "./workspace-observation-first-receipt.js";
/** Reconcile public inputs, material decisions and direct owners on the exact measured source. */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import { sha256File } from "../scripts/sha256-file.js";
import { runVerificationCommand } from "../scripts/verification-process.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { captureEvidenceInputs } from "@agentxm/test-reporting/specification-evidence";
import { readCommandAllocation, inputCoverage } from "./workspace-observation-inputs.js";
import { directResults, passedTestCases, type NamedCase } from "./workspace-observation-direct.js";
import {
  nativeBoundary,
  independentPort,
  restoredSkillDirectories,
  unrelatedSubagentReads,
  packMembershipDirectoryViolations,
  selectedReadBudget,
} from "./workspace-observation-boundaries.js";
import {
  assessFirstWork,
  firstWorkRepeatPolicy,
  reconcileFirstWork,
} from "./workspace-observation-first-work.js";
import { nativeRead, reconcileReads } from "./workspace-observation-causes.js";
import { publicFeatureOperations } from "./workspace-observation-api.js";
import { readerPaths } from "./workspace-observation-reader-evidence.js";
import { transactionPaths } from "./workspace-observation-transaction-evidence.js";
import { compiledWitness, decisionCases, dispatchWitness } from "./workspace-observation-modes.js";

const repo = fileURLToPath(new URL("..", import.meta.url));
const source = Schema.Struct({ revision: Schema.String, modified: Schema.Boolean });
const input = { scenarios: Schema.Array(Schema.String) };
const observation = Schema.Struct({
  route: Schema.String,
  scenario: Schema.String,
  args: Schema.Array(Schema.String),
  assertions: Schema.Array(Schema.String),
  exitCode: Schema.Int,
  filesystem: Schema.String,
  mode: Schema.optional(Schema.String),
  outcome: Schema.optional(Schema.String),
  wireType: Schema.optional(Schema.String),
  json: Schema.optional(Schema.Boolean),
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
  observed: Schema.Struct({ workspaceListings: Schema.Int }),
  workspacePathsObserved: Schema.Int,
  stdoutSha256: Schema.String,
  filesystemSha256: Schema.optional(Schema.String),
});
const campaign = Schema.Struct({
  ...source.fields,
  complete: Schema.Boolean,
  fullCampaign: Schema.optional(Schema.Boolean),
  expectedScenarios: Schema.optional(Schema.Array(Schema.String)),
  selected: Schema.Array(Schema.String),
  inputsStable: Schema.optional(Schema.Boolean),
  sourceDigest: Schema.optional(Schema.String),
  tree: Schema.Array(Schema.Struct({ command: Schema.String, group: Schema.Boolean })),
  flagInputs: Schema.optional(
    Schema.Array(Schema.Struct({ ...input, route: Schema.String, flag: Schema.String })),
  ),
  argumentInputs: Schema.optional(
    Schema.Array(Schema.Struct({ ...input, route: Schema.String, argument: Schema.String })),
  ),
  globalInputs: Schema.optional(Schema.Array(Schema.Struct({ ...input, flag: Schema.String }))),
  observations: Schema.Array(observation),
});
const wire = Schema.Struct({
  testRun: Schema.String,
  complete: Schema.Boolean,
  completeSuite: Schema.Boolean,
  source: Schema.optionalKey(source),
  artifactHashes: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  receipts: Schema.Array(
    Schema.Struct({
      artifact: Schema.String,
      route: Schema.String,
      document: Schema.String,
      exitCode: Schema.Int,
      options: Schema.optionalKey(Schema.Array(Schema.String)),
      testCase: Schema.optionalKey(Schema.Struct({ file: Schema.String, name: Schema.String })),
      stdoutSha256: Schema.String,
    }),
  ),
});
const decode = <A, E>(schema: Schema.Codec<A, E>, file: string) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(schema))(fs.readFileSync(file, "utf8"));
const latest = () => {
  const folder = path.join(repo, "test-results/workspace-observation-routes");
  if (!fs.existsSync(folder)) return undefined;
  return fs
    .readdirSync(folder)
    .map((name) => path.join(folder, name, "report.json"))
    .filter((file) => fs.existsSync(file))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
};
const onlyPassCase = (item: NamedCase | undefined, has: (item: NamedCase) => boolean) =>
  item !== undefined && has(item) ? [item] : [];
const matches = (full: string | undefined, leaf: string) =>
  full === leaf || full?.endsWith(" > " + leaf) === true;
/** A protected preview is an assertion about that mode, with its own successful fixture, owner and state hash. */
const processDecision = (
  row: { route: string; parameters: ReadonlyArray<string>; when?: string | undefined },
  observations: ReadonlyArray<typeof observation.Type>,
) => {
  const candidates = observations.filter((o) => o.route === row.route && o.assertions.length > 0);
  if (row.parameters.length === 1 && row.parameters[0] === "flag:preview")
    return candidates.filter(
      (o) => o.args.includes("--preview") && o.mode === "preview" && o.exitCode === 0,
    );
  if (row.route === "init" && row.parameters.includes("flag:instructions"))
    return candidates.filter((o) => o.scenario.startsWith("controls/setup-instructions-"));
  if (
    row.route === "instructions enable" &&
    row.parameters.some((p) => ["flag:file", "flag:gitignore"].includes(p))
  )
    return candidates.filter((o) => o.scenario.startsWith("controls/instruction-file-"));
  if (["unarchive", "undeprecate", "unyank"].includes(row.route))
    return candidates.filter((o) => o.scenario === "typed/registry/" + row.route);
  if (row.route === "hooks new" && row.parameters.includes("flag:matcher"))
    return candidates.filter((o) => o.scenario === "selection/hook-authoring");
  if (
    row.route === "knowledge concepts query" &&
    row.when === "The expression argument is supplied."
  )
    return candidates.filter((o) => o.scenario.startsWith("selection/knowledge-query"));
  if (row.route === "skills handoff" || row.route === "install") {
    if (row.parameters.includes("flag:agent"))
      return candidates.filter((o) => o.scenario.startsWith("membership/"));
  }
  return [];
};

const program = Effect.gen(function* () {
  const files = yield* FileSystem.FileSystem;
  const reportPath = process.env["AXM_WORKSPACE_ROUTE_REPORT"] ?? latest();
  if (reportPath === undefined) throw new Error("Run the source workspace route campaign first.");
  const report = decode(campaign, reportPath);
  const wirePath = path.join(repo, "test-results/cli-e2e/wire-coverage.json");
  const compiled = fs.existsSync(wirePath) ? decode(wire, wirePath) : undefined;
  const current = captureEvidenceInputs(repo, { runtimeMode: "source", runtimeOutputs: [] });
  const clean =
    (yield* runVerificationCommand(
      ChildProcess.make("git", ["status", "--porcelain=v1"], { cwd: repo }),
    )).stdout === "";
  const native = passedTestCases(repo);
  const issues = [...native.issues];
  const intended = report.expectedScenarios ?? [];
  const actual = new Set(report.observations.map((row) => row.scenario));
  const allExecuted =
    report.fullCampaign === true &&
    intended.length > 0 &&
    new Set(intended).size === intended.length &&
    actual.size === intended.length &&
    report.selected.length === intended.length &&
    intended.every((id) => actual.has(id) && report.selected.includes(id));
  if (!allExecuted)
    issues.push("Each expected fixture must run in a single unfiltered source campaign.");
  if (
    !report.complete ||
    report.inputsStable !== true ||
    !clean ||
    report.modified ||
    report.revision !== current.revision ||
    report.sourceDigest !== current.sourceDigest
  )
    issues.push("The complete source process campaign must use this clean unchanged revision.");
  if (
    compiled?.testRun !== "passed" ||
    !compiled.completeSuite ||
    !compiled.complete ||
    compiled.source?.modified !== false ||
    compiled.source.revision !== current.revision
  )
    issues.push("The complete passing shipped CLI suite must use this clean revision.");
  const hashes = compiled?.artifactHashes;
  if (hashes === undefined || Object.keys(hashes).length === 0)
    issues.push("Missing compiled artifact hashes.");
  for (const [identifier, expected] of Object.entries(hashes ?? {})) {
    const file = identifier.startsWith("file:") ? fileURLToPath(identifier) : identifier;
    if (!(yield* files.exists(file))) {
      issues.push("A measured compiled artifact is absent.");
      continue;
    }
    const digest = yield* sha256File(files, file);
    if (digest !== expected) issues.push("A measured compiled artifact changed after execution.");
  }
  const processes = new Map(report.observations.map((o) => [o.scenario, o]));
  const invalidFile = (yield* Effect.filter(report.observations, (observation) =>
    Effect.gen(function* () {
      const file = path.resolve(path.dirname(reportPath), observation.filesystem);
      return (
        !(yield* files.exists(file)) ||
        observation.filesystemSha256 !== (yield* sha256File(files, file))
      );
    }),
  )).map((observation) => observation.scenario);
  if (invalidFile.length)
    issues.push(invalidFile.length + " physical recorder receipts lack valid content hashes.");
  const projectedState = new Map<
    string,
    { documents: number; directories: number; payloads: number; workspaceDescendants: number }
  >();
  const boundaryChecks = new Map<string, NonNullable<ReturnType<typeof nativeBoundary>>>();
  const ports = new Map<string, NonNullable<ReturnType<typeof independentPort>>>();
  const firstWork = new Map<
    string,
    ReturnType<typeof assessFirstWork> & {
      all: ReturnType<typeof reconcileFirstWork>;
      repeatPolicy: ReturnType<typeof firstWorkRepeatPolicy>;
    }
  >();
  const firstRow = Schema.Struct({
    kind: Schema.Literals(["metadata", "parse", "hash", "fetch", "git"]),
    operation: Schema.String,
    input: Schema.String,
    options: Schema.String,
    result: Schema.String,
    sources: Schema.Array(Schema.String),
    count: Schema.Int,
    ordinals: Schema.optional(Schema.Array(Schema.Int)),
    context: FirstWorkContext,
  });
  const nativeEvents = Schema.Struct({
    firstWork: Schema.optional(Schema.Array(firstRow)),
    operands: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int)),
    documentReads: Schema.Array(nativeRead),
    instructionVisits: Schema.optional(Schema.Array(nativeRead)),
    workspaceReads: Schema.optional(Schema.Array(nativeRead)),
    mutations: Schema.optional(
      Schema.Array(
        Schema.Struct({
          createdExclusiveFile: Schema.optional(Schema.Literal(true)),
          symlinkSource: Schema.optional(Schema.String),
          directoryCreation: Schema.optional(Schema.String),
          releasedLockDirectory: Schema.optional(Schema.String),
          documentWriter: Schema.optional(Schema.String),
          lockTransition: Schema.optional(Schema.String),
          transaction: Schema.optional(Schema.Int),
          changedDirectories: Schema.optional(Schema.Array(Schema.String)),
          skillPlacement: Schema.optional(
            Schema.Struct({ invocation: Schema.String, source: Schema.String }),
          ),
          fileWriteLock: Schema.optional(Schema.String),
          aliasWriter: Schema.optional(Schema.String),
          retirement: Schema.optional(Schema.String),
          instructionStage: Schema.optional(Schema.String),
          reconciliation: Schema.optional(Schema.String),
          operation: Schema.String,
          targets: Schema.Array(Schema.String),
          unit: Schema.optional(Schema.String),
          closure: Schema.optional(Schema.String),
        }),
      ),
    ),
  });
  const exercisedOwners = new Set<string>();
  for (const operation of report.observations) {
    if (operation.demandComparisons === undefined) {
      issues.push("Missing independent consumer challenge: " + operation.scenario);
      continue;
    }
    for (const [method, result] of Object.entries(operation.demandComparisons)) {
      if (result.compared > 0) exercisedOwners.add(method.split(".")[0] ?? method);
      if (result.failedAnswers > 0 || Object.values(result.underlying).some((count) => count > 0))
        issues.push(
          "An independent reader disagreed or repeated native work: " +
            operation.scenario +
            " " +
            method,
        );
    }
  }
  for (const owner of ["settings", "locks", "desired", "records"])
    if (!exercisedOwners.has(owner))
      issues.push("The full campaign has no exercised independent reader for " + owner);
  const repeated = report.observations.flatMap((o) => {
    const file = path.resolve(path.dirname(reportPath), o.filesystem);
    if (!fs.existsSync(file)) return [];
    const probe = decode(nativeEvents, file);
    const events = [
      ...probe.documentReads,
      ...(probe.instructionVisits ?? []),
      ...(probe.workspaceReads ?? []),
    ];
    events.sort((left, right) => (left.ordinal ?? 0) - (right.ordinal ?? 0));
    const nativeCauses = reconcileReads(events, probe.mutations, probe.firstWork);
    if (o.scenario === "typed/hooks/install-with-configuration") {
      const publications = (probe.mutations ?? []).filter(
        (change) => change.operation === "rename" && change.targets[1] === "<workspace>/axm.json",
      );
      if (publications.length !== 1)
        issues.push(
          "A configured Hook install must publish the declaration and preferences in one settings rename; observed " +
            publications.length,
        );
    }
    if (probe.firstWork === undefined)
      issues.push("Missing ordinary first-consumer native work receipt: " + o.scenario);
    else {
      const assessed = assessFirstWork(probe.firstWork);
      const challengedRetirements = new Set<string>();
      for (const stage of retirementChallengeStages(o.scenario)) {
        const sample = (mode: "live" | "prior") => {
          const receipt = path.join(
            path.dirname(file),
            "retirement-" + stage + "-" + mode + ".json",
          );
          if (!fs.existsSync(receipt)) return undefined;
          const read = decode(retirementVariant, receipt),
            replay = mode === "prior";
          return validRetirementVariant(read, stage, replay) ? read : undefined;
        };
        const live = sample("live"),
          prior = sample("prior");
        if (live && prior && live.before === prior.before && live.selected === prior.selected)
          challengedRetirements.add(live.selected);
        else
          issues.push("Missing matched native retirement replays for " + o.scenario + " " + stage);
      }
      const all = reconcileFirstWork(
        probe.firstWork,
        probe.mutations ?? [],
        nativeCauses,
        challengedRetirements,
      );
      const repeatPolicy = firstWorkRepeatPolicy(assessed, all);
      firstWork.set(o.scenario, { ...assessed, all, repeatPolicy });
      if (all.missingOrder)
        issues.push(
          o.scenario + " lacks native ordering for " + all.missingOrder + " ordinary observations.",
        );
      if (repeatPolicy.blockingCount)
        issues.push(
          o.scenario +
            " has " +
            repeatPolicy.blockingCount +
            " ordinary observations awaiting an independent cross-boundary cause.",
        );
      if (repeatPolicy.blockingScopedGroups)
        issues.push(
          o.scenario +
            " has " +
            String(repeatPolicy.blockingScopedGroups) +
            " repeated first-consumer material inputs in one active scope.",
        );
    }
    if (
      [
        "registry/1/install/cold/baseline",
        "registry/1/sync-noop/warm/baseline",
        "local/lint",
        "local/instructions-disable",
      ].includes(o.scenario)
    ) {
      const rows = probe.firstWork ?? [];
      const firstRead = Math.min(
        ...rows.flatMap((r) => (r.context.scope === undefined ? [] : (r.ordinals ?? []))),
      );
      const rootCalls = rows.filter((r) => r.kind === "metadata" && r.input === "<workspace>/");
      const calls = (primitive: string) =>
        rootCalls
          .filter(
            (r) => r.operation.replace(/^promises\./u, "").replace(/Sync$/u, "") === primitive,
          )
          .flatMap((r) => r.ordinals ?? [])
          .filter((at) => at < firstRead).length;
      const pathHandles = calls("open(O_PATH)");
      if (
        !Number.isFinite(firstRead) ||
        calls("realpath") + pathHandles !== 1 ||
        calls("stat(O_PATH)") !== pathHandles ||
        calls("lstat") !== 0
      )
        issues.push(
          o.scenario +
            " must enter its first read scope with one canonical execution-directory selection and zero repeated no-follow root lookups.",
        );
    }
    const publishSelection = /^controls\/publish-(root|typed)-(default|explicit)$/u.test(
      o.scenario,
    );
    if (
      o.scenario === "local/agents-add" ||
      o.scenario === "local/agents-remove" ||
      publishSelection
    ) {
      const file = "<workspace>/axm.lock";
      const metadata = (probe.firstWork ?? []).filter(
        (r) =>
          !r.context.holder &&
          r.kind === "metadata" &&
          r.sources.length === 1 &&
          r.sources[0] === file &&
          r.context.initializedDocument !== undefined,
      );
      const selected = probe.documentReads.filter((r) => !r.holder && r.target === file);
      const confirmed =
        reconcileFirstWork(metadata, [], []).causes[
          "selected-document-version-confirmed-at-first-demand"
        ] ?? 0;
      const unsupported =
        metadata.some(
          (r) => r.context.initializedDocument === "before" && r.operation.endsWith("stat"),
        ) &&
        !metadata.some(
          (r) =>
            r.context.initializedDocument === "after" ||
            r.context.initializedDocument === "confirm",
        );
      const decisions = o.scenario === "local/agents-add" ? 1 : 2;
      if (
        (selected.length === 2 && confirmed !== 2 * decisions) ||
        (selected.length !== 2 && (!unsupported || selected.length !== 2 + decisions))
      )
        issues.push(
          o.scenario +
            " must confirm the initialized lock identity and read permission before readiness, or show unavailable versions before its one fresh fallback.",
        );
    }
    if (o.scenario === "registry/1/list/warm/baseline" && probe.firstWork) {
      const materialCount = (grammar: string, input: string) =>
        probe.firstWork
          ?.filter(
            (r) => r.kind === "parse" && r.operation === grammar && r.sources.includes(input),
          )
          .reduce((sum, r) => sum + r.count, 0);
      if (
        materialCount("JSON.parse", "<workspace>/axm.json") !== 1 ||
        materialCount("parseTOML", "<workspace>/axm.lock") !== 1
      )
        issues.push("Ordinary list must parse the selected settings and lockfile once each.");
    }
    if (
      o.scenario === "controls/view-hook-document" &&
      firstWork.get(o.scenario)?.totals.fetch !== 3
    )
      issues.push(
        "The published Hook view must exercise one selection, one authorization and one payload request.",
      );
    for (const target of packMembershipDirectoryViolations(o.scenario, probe.operands))
      issues.push(
        o.scenario + " must list " + target + " once across layout selection and its consumers.",
      );
    issues.push(
      ...restoredSkillDirectories(o.scenario, probe.operands, probe.workspaceReads ?? []),
    );
    issues.push(
      ...selectedReadBudget(
        o.scenario,
        probe.documentReads,
        probe.workspaceReads ?? [],
        probe.operands,
      ),
    );
    const unrelated = unrelatedSubagentReads(o.scenario, probe.operands);
    if (unrelated.length)
      issues.push(
        "Subagent command observed unrelated native inputs: " +
          o.scenario +
          " " +
          JSON.stringify(unrelated),
      );
    const alternate = independentPort(
      o,
      probe.operands,
      probe.documentReads,
      probe.firstWork ?? [],
    );
    if (alternate) ports.set(o.scenario, alternate);
    const physical = nativeBoundary(
      o.route,
      report.tree.some((n) => n.group && n.command === o.route),
      o.wireType,
      o.args,
      probe.operands,
    );
    if (physical) {
      boundaryChecks.set(o.scenario, physical);
      if (physical.violations.length)
        issues.push(
          "Passive, host or Registry operation exceeded its native input budget: " + o.scenario,
        );
    }
    projectedState.set(o.scenario, {
      documents: probe.documentReads.length,
      workspaceDescendants: Object.keys(probe.operands).filter(
        (name) =>
          (name.startsWith("<workspace>/") && name !== "<workspace>/") ||
          name.startsWith("<home>/.axm/workspace"),
      ).length,
      directories: (probe.workspaceReads ?? []).filter((read) =>
        read.operation.toLowerCase().includes("readdir"),
      ).length,
      payloads: (probe.workspaceReads ?? []).filter(
        (read) => !read.operation.toLowerCase().includes("readdir"),
      ).length,
    });
    if (!probe.workspaceReads || !probe.mutations)
      issues.push("Missing selected native payload and mutation records: " + o.scenario);
    const counts = new Map<string, number>();
    for (const read of events) counts.set(read.target, (counts.get(read.target) ?? 0) + 1);
    return nativeCauses
      .filter((row) => (counts.get(row.target) ?? 0) > 1)
      .map((row) => ({ scenario: o.scenario, ...row }));
  });
  const unexplained = repeated.filter((r) => r.unexplained);
  if (unexplained.length)
    issues.push(
      unexplained.length + " repeated physical reads have no specific independent cause.",
    );
  const routes = new Set(report.tree.map((r) => r.command));
  const direct = directResults([...readerPaths, ...transactionPaths], repo, routes, native.has);
  const unknownDirect = direct.filter((r) => !r.complete).map((r) => r.id);
  if (unknownDirect.length)
    issues.push(
      unknownDirect.length +
        " direct paths lack named independent work, correctness or production evidence.",
    );
  const routed = (
    route: string,
    parameter: string,
    scenarios: ReadonlyArray<string>,
    kind: "flag" | "argument" | "global",
  ) => {
    const semantic = compiledWitness(route, parameter);
    const wires =
      compiled?.testRun === "passed"
        ? compiled.receipts.filter(
            (o) =>
              (kind === "global" || o.route === (route === "" ? "axm" : "axm " + route)) &&
              kind !== "argument" &&
              o.options?.includes(parameter) &&
              o.testCase !== undefined &&
              hashes?.[o.artifact] !== undefined &&
              ((o.document === "result" && o.exitCode === 0) ||
                (semantic !== undefined &&
                  o.testCase.file === semantic.source.slice("apps/cli-e2e/src/".length) &&
                  matches(o.testCase.name, semantic.name))),
          )
        : [];
    const independent = onlyPassCase(dispatchWitness(route, parameter), native.has);
    return {
      parameter,
      kind,
      scenarios: scenarios.filter((id) => processes.has(id)),
      cases: independent,
      wires: wires.map((o) => ({
        source: o.testCase?.file,
        name: o.testCase?.name,
        exitCode: o.exitCode,
        stdoutSha256: o.stdoutSha256,
      })),
      routed:
        scenarios.some((id) => processes.has(id)) || independent.length > 0 || wires.length > 0,
    };
  };
  const allocation = readCommandAllocation(repo);
  const actualInputs = yield* inputCoverage(
    repo,
    allocation,
    report.observations.map((row) => ({
      id: row.scenario,
      command: row.route,
      args: row.args,
      ...(row.json === false ? { json: false } : {}),
    })),
  );
  const flags = (report.flagInputs ?? actualInputs.flagInputs).map((f) => ({
    route: f.route,
    ...routed(f.route, f.flag, f.scenarios, "flag"),
  }));
  const args = (report.argumentInputs ?? actualInputs.argumentInputs).map((f) => ({
    route: f.route,
    ...routed(f.route, f.argument, f.scenarios, "argument"),
  }));
  const globals = (report.globalInputs ?? actualInputs.globalInputs).map((f) => ({
    route: "",
    ...routed("", f.flag, f.scenarios, "global"),
  }));
  const entries = new Map(
    [...flags, ...args].map((f) => [f.route + " " + f.kind + ":" + f.parameter, f]),
  );
  const allBindings = actualInputs.parameterBindings;
  const boundaries = report.tree.map((node) => {
    const results = report.observations.filter((o) => o.route === node.command);
    const owners = direct.filter((d) => d.routes.includes(node.command));
    const localBound =
      results.length > 0 &&
      results.every((r) => {
        const check = boundaryChecks.get(r.scenario);
        return (
          check !== undefined && check.violations.length === 0 && !invalidFile.includes(r.scenario)
        );
      });
    return {
      route: node.command,
      paths: owners.map((o) => o.id),
      boundary: localBound
        ? [...new Set(results.map((r) => boundaryChecks.get(r.scenario)?.authority))].join(", ")
        : undefined,
      complete:
        results.length > 0 &&
        results.every((r) => !invalidFile.includes(r.scenario)) &&
        (localBound || (owners.length > 0 && owners.every((o) => o.complete))),
    };
  });
  const comparisonsByScenario = report.observations.map((operation) => {
    const methods = Object.entries(operation.demandComparisons ?? {}).filter(
      ([, result]) => result.compared > 0,
    );
    const boundary = boundaryChecks.get(operation.scenario);
    const work = projectedState.get(operation.scenario);
    const port = ports.get(operation.scenario);
    const checks = port?.cases.map((test) => ({ ...test, observed: native.has(test) }));
    const beforeSelection =
      operation.exitCode !== 0 &&
      work?.workspaceDescendants === 0 &&
      work.documents === 0 &&
      work.directories === 0 &&
      work.payloads === 0;
    const alternative =
      (boundary && boundary.violations.length === 0 ? boundary.authority : undefined) ??
      (port?.work && checks?.every((test) => test.observed) ? port.authority : undefined) ??
      (beforeSelection
        ? "The request was refused before selecting any project or user workspace descendant."
        : undefined);
    // A successful uncaptured local reader needs a specific mode-level work witness, independent
    // of its route merely appearing among a tested family's allocations.
    return {
      scenario: operation.scenario,
      route: operation.route,
      native: work,
      boundary,
      independentPort:
        port === undefined
          ? undefined
          : { authority: port.authority, work: port.work, cases: checks },
      methods: methods.map(([name, result]) => ({ name, ...result })),
      alternative,
      complete:
        operation.demandComparisons !== undefined &&
        (methods.length > 0 || alternative !== undefined),
    };
  });
  const absentConsumers = comparisonsByScenario
    .filter((row) => !row.complete)
    .map((row) => row.scenario);
  if (absentConsumers.length)
    issues.push(
      absentConsumers.length +
        " normal invocations lack an independent second consumer or confirmed alternate authority.",
    );
  const publicOperations = publicFeatureOperations(repo, boundaries, direct, native);
  issues.push(...publicOperations.issues);
  const bindings = allBindings.map((b) => {
    const inputs = b.parameters.map((p) => entries.get(b.route + " " + p));
    const routeObserved = inputs.length > 0 && inputs.every((i) => i?.routed);
    const fallback = b.parameters.flatMap((p) => {
      const kindAndName = p.split(":");
      const key = kindAndName[1];
      const listed = key === undefined ? undefined : compiledWitness(b.route, key);
      return listed === undefined ? [] : [listed];
    });
    const witnesses =
      b.when === undefined && b.requirements.length === 0
        ? b.parameters.flatMap((p) => {
            const witness = dispatchWitness(b.route, p.slice(p.indexOf(":") + 1));
            return witness === undefined ? [] : [witness];
          })
        : b.when === undefined
          ? []
          : decisionCases(b.route, b.parameters, b.when);
    const semanticInput = fallback.filter((test) =>
      inputs.some((entry) =>
        entry?.wires.some(
          (w) =>
            w.source === test.source.replace("apps/cli-e2e/src/", "") && matches(w.name, test.name),
        ),
      ),
    );
    const modeProcesses = processDecision(b, report.observations);
    const decision =
      (witnesses.length > 0 && witnesses.every(native.has)) ||
      modeProcesses.length > 0 ||
      (b.when === undefined && semanticInput.length > 0);
    const obligations = b.requirements.map((owner) => {
      const cases = owner.source === undefined ? [] : (native.cases.get(owner.source) ?? []);
      // A passing normative suite establishes its requirement. Additional condition-specific witnesses above
      // are independently required when the allocation discriminates between material decisions.
      return { ...owner, observed: cases.length > 0, cases };
    });
    const owner = boundaries.find((row) => row.route === b.route);
    return {
      ...b,
      routeObserved,
      owner: owner?.paths,
      boundary: owner?.boundary,
      cases: witnesses.map((test) => ({ ...test, observed: native.has(test) })),
      processes: modeProcesses.map((o) => o.scenario),
      requirements: obligations,
      complete:
        routeObserved &&
        owner?.complete === true &&
        (b.when === undefined || decision) &&
        obligations.every((ob) => ob.observed) &&
        (obligations.length > 0 || decision),
    };
  });
  const gaps = bindings
    .filter((b) => !b.complete)
    .map((b) => ({
      route: b.route,
      parameters: b.parameters,
      when: b.when,
      routed: b.routeObserved,
      missingNormative: b.requirements.filter((r) => !r.observed).map((r) => r.requirement),
      missingDecision:
        b.when !== undefined &&
        b.processes.length === 0 &&
        (b.cases.length === 0 || b.cases.some((c) => !c.observed)),
    }));
  const missingBoundaries = boundaries.filter((b) => !b.complete).map((b) => b.route);
  const missingInputs = [...flags, ...args, ...globals]
    .filter((f) => !f.routed)
    .map((f) => ({ route: f.route, parameter: f.parameter, kind: f.kind }));
  if (missingBoundaries.length)
    issues.push(missingBoundaries.length + " CLI routes need a proven independent work boundary.");
  if (missingInputs.length)
    issues.push(missingInputs.length + " public inputs are missing normal dispatch.");
  if (gaps.length)
    issues.push(
      gaps.length +
        " of " +
        bindings.length +
        " material parameter bindings lack complete evidence.",
    );
  const destination = path.join(path.dirname(reportPath), "input-evidence.json");
  fs.writeFileSync(
    destination,
    JSON.stringify(
      {
        revision: current.revision,
        sourceDigest: current.sourceDigest,
        issues,
        repeated,
        unexplained,
        comparisonsByScenario,
        absentConsumers,
        firstConsumerWork: Object.fromEntries(firstWork),
        publicFeatureOperations: publicOperations.entries,
        direct,
        missingDirect: unknownDirect,
        boundaries,
        missingBoundaries,
        flags,
        args,
        globals,
        missingInputs,
        bindings,
        gaps,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Material binding results " +
      (bindings.length - gaps.length) +
      "/" +
      bindings.length +
      "; " +
      flags.filter((f) => f.routed).length +
      "/" +
      flags.length +
      " routed option appearances; " +
      (direct.length - unknownDirect.length) +
      "/" +
      direct.length +
      " direct paths. " +
      destination,
  );
  if (process.env["AXM_WORKSPACE_EVIDENCE_FINAL"] === "1" && issues.length)
    throw new Error(issues.join("\n"));
});
NodeRuntime.runMain(program.pipe(Effect.provide(NodeServices.layer)));
