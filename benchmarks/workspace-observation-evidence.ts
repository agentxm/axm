import {
  retirementChallengeStages,
  retirementVariant,
  validRetirementVariant,
} from "./workspace-observation-retirements.js";
import { FirstWorkContext } from "./workspace-observation-first-receipt.js";
/** Reconcile public inputs, material decisions and direct owners on the exact measured source. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";
import ts from "typescript";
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
import {
  nativePublicationTests,
  nativeRead,
  reconcileReads,
} from "./workspace-observation-causes.js";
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
  if (row.route === "setup" && row.parameters.includes("flag:instructions"))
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

/** A newly conditional plan must replace the concrete nonapplicability witness with a positive warning case. */
const withdrawalHasNoPolicy = () => {
  const file = path.join(
    repo,
    "packages/core/workspace-features/src/configuration/membership/configure-agents.ts",
  );
  const tree = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  for (const statement of tree.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const d of statement.declarationList.declarations) {
      if (
        !ts.isIdentifier(d.name) ||
        d.name.text !== "removePlan" ||
        !d.initializer ||
        !ts.isArrowFunction(d.initializer)
      )
        continue;
      const returned = d.initializer.body;
      const body = ts.isParenthesizedExpression(returned) ? returned.expression : returned;
      if (!ts.isObjectLiteralExpression(body)) return false;
      return body.properties.every(
        (prop) =>
          ts.isPropertyAssignment(prop) &&
          ts.isIdentifier(prop.name) &&
          ["_tag", "name", "description", "presentation", "jobs"].includes(prop.name.text),
      );
    }
  }
  return false;
};

const program = Effect.gen(function* () {
  const reportPath = process.env["AXM_WORKSPACE_ROUTE_REPORT"] ?? latest();
  if (reportPath === undefined) throw new Error("Run the source workspace route campaign first.");
  const report = decode(campaign, reportPath);
  const wirePath = path.join(repo, "test-results/cli-e2e/wire-coverage.json");
  const compiled = fs.existsSync(wirePath) ? decode(wire, wirePath) : undefined;
  const current = captureEvidenceInputs(repo, { runtimeMode: "source", runtimeOutputs: [] });
  const clean =
    execFileSync("git", ["status", "--porcelain=v1"], { cwd: repo, encoding: "utf8" }) === "";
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
    if (!fs.existsSync(file)) {
      issues.push("A measured compiled artifact is absent.");
      continue;
    }
    const digest = yield* Effect.promise(async () => {
      const h = createHash("sha256");
      for await (const bytes of fs.createReadStream(file)) h.update(bytes);
      return h.digest("hex");
    });
    if (digest !== expected) issues.push("A measured compiled artifact changed after execution.");
  }
  const processes = new Map(report.observations.map((o) => [o.scenario, o]));
  const invalidFile = report.observations
    .filter((o) => {
      const file = path.resolve(path.dirname(reportPath), o.filesystem);
      return (
        !fs.existsSync(file) ||
        o.filesystemSha256 !== createHash("sha256").update(fs.readFileSync(file)).digest("hex")
      );
    })
    .map((o) => o.scenario);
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
      if (!Number.isFinite(firstRead) || calls("realpath") !== 1 || calls("lstat") !== 0)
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
      o.route,
      o.args,
      o.exitCode,
      probe.operands,
      probe.documentReads,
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
  if (
    repeated.some((r) => r.cause === "Hook.confirmConfigurationInput") &&
    !native.has({
      source: "packages/core/workspace-features/src/configuration/hooks/configure-hook.test.ts",
      name: "refuses workspace package content edited under the lock through the locked content recheck",
    })
  )
    issues.push(
      "The locked Hook configuration comparison requires its changed-canonical-script refusal.",
    );
  if (
    [...firstWork.values()].some(
      (work) =>
        work.distinctTreeHashes > 0 ||
        work.all.causes["framed-independent-selected-physical-trees"],
    )
  ) {
    const source = "packages/core/workspace-features/src/lifecycle/handoff.test.ts";
    for (const shared of [false, true])
      if (
        !native.has({
          source,
          name:
            "hashes each independently admitted Handoff tree once, same physical source: " + shared,
        })
      )
        issues.push(
          "Physical Handoff tree hashing requires the real alias and changed-only-upstream controls: " +
            shared,
        );
  }
  if (
    [...firstWork.values()].some(
      (work) => work.all.causes["framed-independent-selected-physical-trees"],
    ) &&
    !native.has({
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "counts a streamed package comparison once per selected directory and verified native file set",
    })
  )
    issues.push(
      "Independent tree comparisons require positive and adverse native source-set coverage.",
    );
  if (
    repeated.some(
      (r) => r.cause === "inspect the canonical source after placing its native Skill link",
    ) &&
    !native.has({
      source: "packages/core/workspace-features/src/sync/postconditions-share-observation.test.ts",
      name: "fresh Skill ownership after placing native links detects a competing canonical body edit",
    })
  )
    issues.push(
      "Post-placement ownership requires an observed new native link and a conflicting canonical body after the publication.",
    );
  if (
    [...firstWork.values()].some(
      (work) =>
        work.all.causes["confirmed-the-native-file-and-its-parents-after-the-locked-insertion"],
    )
  ) {
    for (const changed of [false, true]) {
      if (
        !native.has({
          source:
            "packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.spec.ts",
          name: `a present insertion uses its existing file identity and detects the same file in a replacement parent: ${changed}`,
        })
      )
        issues.push(
          "Native insertion readback requires the unchanged and replaced-parent native file identity controls.",
        );
    }
  }
  if (
    (repeated.some((r) => r.cause === "revalidated the native quarantine rename") ||
      [...firstWork.values()].some(
        (w) => w.all.causes["readmitted-the-original-route-after-allocating-its-actual-quarantine"],
      )) &&
    !native.has({
      source: "packages/core/workspace-kernel/src/settlement/retirement.test.ts",
      name: "reselects the native retirement link after creating its quarantine and preserves a replacement",
    })
  )
    issues.push(
      "The native retirement route requires an independently redirected target during its actual quarantine allocation.",
    );
  if (
    [...firstWork.values()].some(
      (w) =>
        w.all.causes["selected-where-to-allocate-quarantine-after-protecting-the-original-entry"],
    ) &&
    ![true, false].every((changed) =>
      native.has({
        source: "packages/core/workspace-kernel/src/settlement/retirement.test.ts",
        name:
          "rechecks the retirement namespace after the original is copied, new workspace marker: " +
          changed,
      }),
    )
  )
    issues.push(
      "Quarantine selection requires a copied original, a fresh authority check and a refusal before allocation when a foreign marker appeared.",
    );
  if (
    [...firstWork.values()].some(
      (w) => w.all.causes["fresh-file-Registry-publication-condition"],
    ) &&
    !native.has({
      source: "packages/supporting/registry-client/src/client.test.ts",
      name: "rejects a stale preview condition before writing",
    })
  )
    issues.push(
      "A file Registry precondition requires a changed target being refused under its publication lock.",
    );
  if (
    [...firstWork.values()].some(
      (w) =>
        w.all.causes["fresh-Registry-planning-exposure"] ||
        w.all.causes["fresh-Registry-acquisition-after-planning"] ||
        w.all.causes["fresh-Registry-archive-after-confirmation"] ||
        w.all.causes["fresh-Registry-archive-in-admitted-callback"],
    )
  ) {
    for (const test of [
      {
        source:
          "packages/core/workspace-kernel/src/sources/providers/registry/host-provider.test.ts",
        name: "pinned planning inspections share one extraction, reauthorize independent exposure, and release with their caller",
      },
      {
        source: "packages/supporting/registry-client/src/local-exact-content.test.ts",
        name: "admits file Registry items independently without HTTP or credential lookup",
      },
      {
        source:
          "packages/core/workspace-kernel/src/planning/plan/rechecks-registry-exposure.spec.ts",
        name: "revoked-during-confirmation",
      },
      {
        source: "scripts/workspace-observation-registry-reads.test.ts",
        name: "Registry integrity requires every returned native chunk of a freshly opened archive in each specified stage",
      },
    ])
      if (!native.has(test))
        issues.push(
          "Repeated Registry archive hashing requires the independent admission and byte-tampering case " +
            test.name,
        );
  }
  if (repeated.some((r) => r.cause === "axm.native.admit-claim")) {
    for (const test of [
      {
        source: "packages/core/workspace-kernel/src/settlement/transaction.test.ts",
        name: "rechecks a held target after claiming it and refuses a newly nested workspace",
      },
      {
        source: "packages/core/workspace-kernel/src/settlement/boundary-claims.test.ts",
        name: "checks a repeated claim without publishing the same table and detects lost ownership",
      },
    ])
      if (!native.has(test))
        issues.push(
          "Native claim admission requires existing and competing physical authority: " + test.name,
        );
  }
  if (
    repeated.some((r) => r.cause === "admit source and target for the published instruction alias")
  ) {
    const source =
      "packages/core/workspace-kernel/src/projection/instructions/instructions.test.ts";
    for (const name of [
      "refuses a source edited after observation before publishing anything",
      "admits the source of the first missing alias once and publishes those exact bytes",
    ])
      if (!native.has({ source, name }))
        issues.push(
          "Instruction publication requires its independent byte-admission case: " + name,
        );
  }
  if (
    repeated.some(
      (r) => r.cause === "Instructions.afterTransition" || r.cause === "Instructions.verifyApplied",
    )
  ) {
    for (const value of [false, true]) {
      const test = {
        source:
          "packages/core/workspace-kernel/src/projection/instructions/shares-workspace-discovery.test.ts",
        name:
          "observes sources added during transition and reports a published copy edited before readback (edit=" +
          value +
          ")",
      };
      if (!native.has(test))
        issues.push(
          "Instruction verification requires the changed source and edited output cases: " +
            test.name,
        );
    }
  }
  if (
    processes.has("controls/setup-instructions-selected") &&
    !native.has({
      source:
        "packages/core/workspace-features/src/configuration/setup/bootstrap-workspace.test.ts",
      name: "unattended instruction choice and alias prediction consume the same source bytes after probing the filesystem",
    })
  )
    issues.push(
      "The selected setup source requires its counted plan, changed input and real alias.",
    );
  if (
    repeated.some((r) => r.cause === "Setup.admitInstructionProjection") &&
    !native.has({
      source:
        "packages/core/workspace-features/src/configuration/setup/bootstrap-workspace.test.ts",
      name: "setup discovers an instruction source added after publishing the selected settings",
    })
  )
    issues.push(
      "Setup requires the native instruction change between selection and first publication.",
    );
  if (
    (repeated.some((r) => r.cause === "SyncWorkspace.verifyPreflight") ||
      [...firstWork.values()].some(
        (w) => w.all.causes["confirm-sync-preflight-on-independent-inputs"],
      )) &&
    !native.has({
      source: "packages/core/workspace-features/src/sync/postconditions-share-observation.test.ts",
      name: "refuses an edit to a selected input during sync preflight verification",
    })
  )
    issues.push("Sync preflight verification needs its independently changed selected input case.");
  if (
    repeated.some((r) => r.cause === "revalidate selected publication before upload") &&
    !native.has({
      source:
        "packages/core/workspace-features/src/publishing/source-state/prepared-distribution-is-revalidated.spec.ts",
      name: "source changed while authoritative preview is pending: true",
    })
  )
    issues.push(
      "Publication validation needs the independently changed source during Registry preview.",
    );
  for (const [owner, test] of nativePublicationTests)
    if (repeated.some((r) => r.cause === owner) && !native.has(test))
      issues.push(
        "Native writer verification needs its own changed-input case: " + owner + " " + test.name,
      );
  if (repeated.some((r) => r.cause === "validate selected authored roots")) {
    const source =
      "packages/core/workspace-kernel/src/workspace-state/workspace/initialized-directories.test.ts";
    for (const mode of ["confirmed", "changed", "unsupported", "verification"])
      if (
        !native.has({
          source,
          name: "the first workspace reader checks its authored directory membership: " + mode,
        })
      )
        issues.push(
          "Workspace layout handoff needs its same-directory, changed or independent reader control: " +
            mode,
        );
  }
  if (repeated.some((r) => r.cause === "acquire selected source into a private package")) {
    const tests = [
      {
        source: "packages/core/workspace-features/src/authoring/fork/package-staging.test.ts",
        name: "fork refuses an identity changed between package selection and private staging",
      },
      {
        source: "packages/core/workspace-features/src/authoring/fork/package-staging.test.ts",
        name: "private package staging leaves selected facts shared, refuses escaped bytes and releases its files",
      },
      {
        source: "packages/core/workspace-features/src/authoring/fork/package-staging.test.ts",
        name: "a host allocating scratch inside the selected project invalidates its directory membership",
      },
      {
        source: "packages/core/workspace-features/src/authoring/import-native-package.test.ts",
        name: "native Skill selection and copying share one root listing and still inspect its nested payload",
      },
    ];
    for (const test of tests)
      if (!native.has(test))
        issues.push(
          "Package staging requires its native selection, changed source and resource cleanup proof: " +
            test.name,
        );
  }
  if (
    repeated.some(
      (r) =>
        r.cause === "select fixture input after completed child" ||
        r.cause === "completed Hook child requires current package content",
    )
  ) {
    const source =
      "packages/core/workspace-features/src/authoring/hooks/executes-declared-fixtures.spec.ts";
    for (const changed of [false, true])
      if (
        !native.has({
          source,
          name:
            "shares one expected file per fixture and rereads inputs after the child: changed " +
            changed,
        })
      )
        issues.push(
          "Fixture input selection needs the equivalent stdout/stderr and child-edited input evidence: changed " +
            changed,
        );
  }
  if (
    repeated.some((r) => r.cause === "capture selected local input in acquired package") &&
    !native.has({
      source: "packages/core/workspace-features/src/lifecycle/install/git-discovery.test.ts",
      name: "a local transition owns its copy, observes a new selection and releases both acquired packages",
    })
  )
    issues.push(
      "Local source acquisition needs independent source replacement and scratch cleanup evidence.",
    );
  if (
    repeated.some(
      (r) => r.cause === "Hook.confirmExportSource" || r.cause === "Hook.admitExportSource",
    )
  ) {
    const source =
      "packages/core/workspace-features/src/authoring/hooks/exports-self-contained-native-bundles.spec.ts";
    for (const name of [
      "refuses a source edit between bundle capture and independent export confirmation",
      "refuses consumer configuration and changed source content",
    ])
      if (!native.has({ source, name }))
        issues.push(
          "Export confirmation and admission need independently changed package bytes: " + name,
        );
  }
  if (repeated.some((r) => r.cause?.startsWith("KnowledgeCorpus."))) {
    for (const test of [
      {
        source: "packages/core/workspace-features/src/knowledge-query/knowledge-revision.test.ts",
        name: "retries a changing corpus and returns one stable capture",
      },
      {
        source:
          "packages/core/workspace-features/src/knowledge-query/corpus/refuses-changing-corpus.spec.ts",
        name: "refuses one capture whose sources keep changing",
      },
    ])
      if (!native.has(test))
        issues.push(
          "Knowledge stable capture needs its witnessed changed-byte retry and refusal: " +
            test.name,
        );
  }
  if (
    repeated.some((read) => read.cause === "axm.verify.configured-agent-outcomes") &&
    !native.has({
      source: "packages/core/workspace-features/src/lifecycle/update/settled-artifacts.test.ts",
      name: "a settled Hook update verifies a newly linked native reader before reporting convergence",
    })
  )
    issues.push(
      "Configured Hook readback requires the applied candidate to detect a newly linked native reader.",
    );
  for (const test of [
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "requires a new live lease and its actual journal copy before crediting a rollback document check",
    },
    {
      source: "packages/core/workspace-kernel/src/settlement/runtime-directories.test.ts",
      name: "a new workspace marker after the last directory is recorded refuses the completed route",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "only the scratch directories carrying the same native lock grant justify their before and after checks",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "allocating a closed-over quarantine separates its original target selection from rename admission",
    },
    {
      source:
        "packages/core/workspace-kernel/src/workspace-state/desired/document-round-trip.test.ts",
      name: "stored inverse selection uses one observed document identity and publication still rejects a replacement",
    },
    {
      source: "packages/core/workspace-kernel/src/locations/container-receipts.test.ts",
      name: "a live ordinary container supplies the spelling of its root and rejects a redirected parent on the next capture",
    },
    {
      source: "packages/core/workspace-kernel/src/locations/workspace-markers.test.ts",
      name: "admission stops at one genuinely missing directory and sees nested markers on the next attempt",
    },
    {
      source: "packages/core/workspace-kernel/src/locations/workspace-markers.test.ts",
      name: "a container identity consumes the same directory stat that admitted its markers and a new capture sees replacement",
    },
    {
      source:
        "packages/core/workspace-kernel/src/workspace-state/workspace/physical-observations-preserve-live-boundaries.spec.ts",
      name: "a physical view preserves its host resolver across consumers and expires its alias answer",
    },
    {
      source: "packages/core/workspace-kernel/src/agent-adapters/native-config-readers.test.ts",
      name: "two proposals share configured alias resolution and a fresh selection detects a new co-reader: initially absent",
    },
    ...["unchanged", "added-link", "unsupported"].map((mode) => ({
      source:
        "packages/core/workspace-kernel/src/workspace-state/workspace/initialized-directories.test.ts",
      name: "layout confirms initially absent direct authored roots through their parent: " + mode,
    })),
    {
      source:
        "packages/core/workspace-kernel/src/projection/captured-external-native-roots.spec.ts",
      name: "settlement and native writers share one selected root capture and refuse its replacement",
    },
    {
      source:
        "packages/core/workspace-features/src/lifecycle/install/reinstall-is-idempotent.spec.ts",
      name: "explicit root install preserves an accepted Git commit after its branch advances",
    },
    {
      source: "packages/core/workspace-features/src/linting/run/preview-is-pure.spec.ts",
      name: "probes only enabled instructions before sharing lint inputs and observes a later disabled configuration",
    },
    {
      source: "packages/core/workspace-kernel/src/locations/live.test.ts",
      name: "the selected native resolver follows an existing alias once and respects changed and foreign filesystem authorities",
    },
    {
      source:
        "packages/core/workspace-kernel/src/workspace-state/workspace/materialized-tree.test.ts",
      name: "a package validator and source hash use the same regular file bytes and refresh a changed tree",
    },
    {
      source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
      name: "independent strict and advisory readers frame the package once in either order",
    },
    {
      source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
      name: "independent package admissions reread files and share only the unchanged advisory framing result",
    },
    {
      source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
      name: "a confirmed tree reselects all entries and frames only a changed file, mode, name or link selection",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "a settled Hook needs independently reread canonical bytes and the same native consumer across its two candidate gates",
    },
    {
      source: "scripts/workspace-observation-causes.test.ts",
      name: "requires an empty private allocation and its observed writes before quota and copy may each list a Registry source",
    },
    {
      source: "scripts/workspace-observation-registry-reads.test.ts",
      name: "matches extraction writes to the actual allocated staging root and keeps independent stages and names separate",
    },
    {
      source: "packages/core/workspace-kernel/src/acquisition/canonical-directory.test.ts",
      name: "staging refuses a competing directory created during parent preparation and preserves its bytes",
    },
    {
      source: "packages/core/workspace-kernel/src/acquisition/canonical-directory.test.ts",
      name: "a newly marked replacement parent refuses the child staging claim after a successful mkdir",
    },
    {
      source: "packages/core/workspace-kernel/src/acquisition/canonical-directory.test.ts",
      name: "the scaffold primary file supplies its committed digest to an equal render under the same transaction",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "disambiguates equal projection text only for the returned range in its selected physical file",
    },
    {
      source:
        "packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.spec.ts",
      name: "an admitted child needs no second ancestor walk when its parent exists and a later nested workspace is refused",
    },
    {
      source: "packages/core/workspace-kernel/src/acquisition/copy-directory-observation.test.ts",
      name: "the admitted copy selects current directory members, file sizes and link targets after scratch measurement",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "a final tree check follows only a settled output of the same package that the native consumer reopens",
    },
    {
      source: "packages/core/workspace-features/src/lifecycle/update/settled-artifacts.test.ts",
      name: "a settled Hook compares the current canonical executable again before declaring its configured outcome",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "a held package digest needs the complete new tree after both physical documents of the same candidate admission",
    },
    {
      source: "scripts/workspace-observation-first-work.test.ts",
      name: "a second package hash consumes exactly its own freshly streamed physical tree digest",
    },
    {
      source:
        "packages/core/workspace-kernel/src/workspace-state/workspace/transaction-file-reads.test.ts",
      name: "published tree readers reselect each native input and share its strict frame until the file or membership changes",
    },
    {
      source: "packages/core/workspace-kernel/src/sources/shared-acquisitions.test.ts",
      name: "acquisition between workspace read phases rechecks the inherited transport and shares only the selected fingerprint",
    },
    {
      source: "packages/supporting/registry-client/src/client.test.ts",
      name: "a visibility write reselects the file index and reuses only the exact revision input",
    },
    {
      source: "packages/core/extension-kinds/src/knowledge/manager.test.ts",
      name: "refuses prepared Knowledge whose staged copy changed before publication",
    },
    {
      source:
        "packages/core/workspace-features/src/authoring/hooks/exports-self-contained-native-bundles.spec.ts",
      name: "refuses consumer configuration and changed source content",
    },
    {
      source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
      name: "a typed directory listing supplies names while names alone leave entry types unread",
    },
    {
      source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
      name: "equivalent Hook configuration hashes one byte stream and an edited value hashes a new stream",
    },
    {
      source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
      name: "Hook review keeps the current and proposed values for each package until its input changes",
    },
    {
      source:
        "packages/core/workspace-kernel/src/workspace-state/workspace/accepted-canonical-ref.test.ts",
      name: "reads package ownership without opening its contents and preserves a newly shared binding",
    },
    {
      source:
        "packages/core/workspace-kernel/src/locations/container-receipts-require-continuous-identity.spec.ts",
      name: "one entry observation supplies a self-rooted receipt and a replaced anchor expires it",
    },
    {
      source:
        "packages/core/workspace-kernel/src/locations/container-receipts-require-continuous-identity.spec.ts",
      name: "two readers confirm one receipt version and reject an equal-length corrupt replacement",
    },
    {
      source: "packages/core/workspace-features/src/inspection/show/content-read-view.test.ts",
      name: "a stricter check reads bytes again when size and mtime cannot distinguish an edit",
    },
    {
      source:
        "packages/core/workspace-features/src/publishing/visibility/visibility-intent-capture.test.ts",
      name: "status and a second manifest reader share bytes, then a later evaluation observes changed intent",
    },
    {
      source: "packages/core/workspace-features/src/lifecycle/accepted-content-planning.test.ts",
      name: "prepares another version over an intact Hook from the fetched package",
    },
    {
      source: "packages/core/workspace-features/src/lifecycle/activation/planning-reads.test.ts",
      name: "refuses a hook enable whose tree changes after settlement observed it",
    },
    ...[false, true].flatMap((edit) => [
      {
        source: "packages/core/workspace-kernel/src/settlement/runtime-directories.test.ts",
        name:
          "the final directory verifies its own ordinary anchor once after creation, replacement: " +
          edit,
      },
      {
        source:
          "packages/core/workspace-features/src/lifecycle/uninstall/packs/pack-removal.test.ts",
        name:
          "checks native use of the admitted Pack immediately before retirement, registration added: " +
          edit,
      },
      {
        source: "packages/core/workspace-kernel/src/planning/plan/composite-child-plan.test.ts",
        name:
          "ordinary child selection keeps sibling observations and the parent alone seals its files (material: " +
          edit +
          ")",
      },
      {
        source: "packages/core/workspace-kernel/src/planning/plan/composite-child-plan.test.ts",
        name:
          "keep both seals around an external execution review (edit during review: " + edit + ")",
      },
    ]),
  ])
    if (!native.has(test))
      issues.push(
        "The operation evidence is missing an independent changed-input or physical work check: " +
          test.name,
      );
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
  const actualInputs = inputCoverage(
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
  const noWithdrawalPolicy = withdrawalHasNoPolicy();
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
    const policyExemption =
      b.route === "agents remove" &&
      b.when === "A removal plan actually contains the warning condition.";
    const applicability =
      policyExemption && noWithdrawalPolicy
        ? "The removal plan supplies withdrawal steps without a plan-level warning policy. Matching native previews, candidate IDs, and zero warnings with and without the option verify the present boundary. The plan resolver reads the candidate’s top-level risk conditions."
        : undefined;
    return {
      ...b,
      applicability,
      routeObserved,
      owner: owner?.paths,
      boundary: owner?.boundary,
      cases: witnesses.map((test) => ({ ...test, observed: native.has(test) })),
      processes: modeProcesses.map((o) => o.scenario),
      requirements: obligations,
      complete:
        routeObserved &&
        owner?.complete === true &&
        (!policyExemption || noWithdrawalPolicy) &&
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
await Effect.runPromise(program);
