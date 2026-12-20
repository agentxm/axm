/**
 * Render the per-change specification verdict for one proposed change.
 *
 * Usage:
 *   bun specification-verdict.ts [--base <revision>]
 *
 * Discovers specifications on both sides through project ownership — the
 * base revision's tracked tree and the working tree's project graph — keys
 * them by requirement identity, compares metadata, decisive examples, and
 * normalized bodies, then joins input-bound native runner receipts. An
 * optional `specifications/disposition-ledger.json` explains removals.
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import * as FileSystem from "effect/FileSystem";
import * as Stdio from "effect/Stdio";
import * as Stream from "effect/Stream";
import { VerificationFailed, runVerificationCommand } from "./verification-process.js";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { readCachedProjectGraph } from "@nx/devkit";

import { collectCatalog, formatIssue } from "./specification-catalog-lib.js";
import {
  computeVerdict,
  parseDispositionLedger,
  renderVerdictMarkdown,
} from "./specification-verdict-lib.js";
import {
  captureEvidenceInputs,
  digestContent,
  readEvidenceRuns,
  type EvidenceInputs,
  type EvidenceRun,
} from "@agentxm/test-reporting/specification-evidence";
import { resolveEvidenceRuntimeOutputs } from "@agentxm/test-reporting/specification-evidence-task";
import {
  discoverExecutionBindings,
  discoverSpecifications,
  gitRefWorkspace,
  readWorkspace,
} from "./workspace-discovery.js";

const scriptsRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = path.resolve(scriptsRoot, "..");
const DISPOSITION_LEDGER = "specifications/disposition-ledger.json";

const git = (...args: string[]) =>
  runVerificationCommand(ChildProcess.make("git", args, { cwd: repoRoot })).pipe(
    Effect.map(({ stdout }) => stdout.trimEnd()),
  );

const resolveBaseRevision = Effect.gen(function* () {
  const explicitIndex = process.argv.indexOf("--base");
  const explicit = explicitIndex >= 0 ? process.argv[explicitIndex + 1] : undefined;
  if (explicit !== undefined) {
    return explicit;
  }
  for (const candidate of ["origin/main", "main"]) {
    const result = yield* Effect.result(git("merge-base", candidate, "HEAD"));
    if (result._tag === "Success") return result.success;
  }
  return "HEAD";
});
const inspect = <A>(read: () => A) =>
  Effect.try({
    try: read,
    catch: (cause) => new VerificationFailed({ detail: String(cause), cause }),
  });

const generate = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const baseRevision = yield* git(
    "rev-parse",
    "--verify",
    `${yield* resolveBaseRevision}^{commit}`,
  );

  // The base is accepted history; its discovery issues are not this change's to fix.
  const baseWorkspace = yield* gitRefWorkspace(baseRevision, repoRoot);
  const baseSources = yield* inspect(() => discoverSpecifications(baseWorkspace).specifications);

  const workspace = yield* readWorkspace;
  const { headCatalog, headSources } = yield* inspect(() => {
    const discovered = discoverSpecifications(workspace);
    const bindings = discoverExecutionBindings(workspace);
    const headCatalog = collectCatalog({
      repoRoot,
      specifications: discovered.specifications.map((entry) => entry.specification),
      executionBindings: bindings.bindings,
      issues: [...discovered.issues, ...bindings.issues],
    });
    if (headCatalog.issues.some((issue) => issue.severity === "error")) {
      throw new Error(
        `Cannot render a verdict for an invalid specification catalog:\n${headCatalog.issues
          .filter((issue) => issue.severity === "error")
          .map(formatIssue)
          .join("\n")}`,
      );
    }
    return { headCatalog, headSources: discovered.specifications };
  });

  const evidence = yield* inspect(() => readEvidenceRuns(repoRoot));
  const evidenceIssues = [...evidence.issues];
  const ledgerPath = path.join(repoRoot, DISPOSITION_LEDGER);
  const ledger = (yield* fs.exists(ledgerPath))
    ? parseDispositionLedger(yield* fs.readFileString(ledgerPath))
    : { ledger: [], issues: [] };
  evidenceIssues.push(...ledger.issues.map((issue) => `${DISPOSITION_LEDGER}: ${issue}`));

  const changedFiles = [
    ...new Set([
      ...(yield* git("diff", "--name-only", "-z", baseRevision, "--")).split("\0"),
      ...(yield* git("ls-files", "--others", "--exclude-standard", "-z")).split("\0"),
    ]),
  ].filter(Boolean);
  const specificationSources = new Set([
    ...baseSources.map((entry) => entry.specification.source),
    ...headSources.map((entry) => entry.specification.source),
  ]);
  const sourceDigests = new Map([
    ...headSources.map((entry) => [entry.specification.source, entry.contentDigest] as const),
  ]);
  for (const entry of headCatalog.executionBindings)
    sourceDigests.set(
      entry.source,
      digestContent(yield* fs.readFile(path.join(repoRoot, entry.source))),
    );
  const verdict = yield* inspect(() => {
    const graph = readCachedProjectGraph();
    const inputsByTask = new Map<string, EvidenceInputs>();
    const currentInputs = (run: EvidenceRun): EvidenceInputs | undefined => {
      if (run.task === null) return undefined;
      const key = JSON.stringify([run.task, run.inputs.runtimeMode]);
      const cached = inputsByTask.get(key);
      if (cached !== undefined) return cached;
      const outputs = resolveEvidenceRuntimeOutputs(graph, run.task);
      if (outputs === undefined) return undefined;
      const inputs = captureEvidenceInputs(repoRoot, {
        runtimeMode: run.inputs.runtimeMode,
        runtimeOutputs: outputs,
      });
      inputsByTask.set(key, inputs);
      return inputs;
    };
    return computeVerdict(baseSources, headSources, {
      currentInputs,
      runs: evidence.runs,
      executionBindings: headCatalog.executionBindings,
      sourceDigests,
      implementationChanges: changedFiles.filter((file) => !specificationSources.has(file)),
      issues: evidenceIssues,
      dispositions: ledger.ledger,
    });
  });
  const stdio = yield* Stdio.Stdio;
  yield* Stream.run(
    Stream.make(`${renderVerdictMarkdown(verdict)}\n`),
    stdio.stdout({ endOnDone: false }),
  );
});
NodeRuntime.runMain(generate.pipe(Effect.provide(NodeServices.layer)));
