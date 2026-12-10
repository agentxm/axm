/** Vitest host adapter: capture execution inputs before running and outcomes after. */
import * as fs from "node:fs";
import * as path from "node:path";
import type { Reporter, TestCase, TestModule, TestSpecification } from "vitest/node";
import { readCachedProjectGraph } from "@nx/devkit";

import {
  captureEvidenceInputs,
  digestContent,
  sameEvidenceInputs,
  type EvidenceInputs,
  type EvidenceRun,
  type ReceiptPurpose,
} from "./specification-evidence.js";
import { isTestPurpose } from "./test-purpose.js";
import { resolveEvidenceRuntimeOutputs } from "./specification-evidence-task.js";

interface Options {
  readonly repoRoot: string;
  readonly outputDirectory: string;
  /** Nx project whose test target runs this configuration. */
  readonly project: string;
  /** Results directory and receipt name; distinct per target of one project. */
  readonly suite: string;
  readonly runtimeMode: EvidenceInputs["runtimeMode"];
}

/**
 * The purpose the shared purpose setup attached to every test in the file.
 * Absent or disagreeing labels leave the file unlabelled, so a specification
 * that ran without its labelling never reads as specification evidence.
 */
const filePurpose = (tests: readonly TestCase[]): ReceiptPurpose => {
  const purposes = new Set(
    tests.map((test) => {
      const value: unknown = Reflect.get(test.meta(), "purpose");
      return isTestPurpose(value) ? value : "unlabelled";
    }),
  );
  const [purpose] = purposes;
  return purposes.size === 1 && purpose !== undefined ? purpose : "unlabelled";
};

export default class SpecificationEvidenceReporter implements Reporter {
  private inputs: EvidenceInputs | undefined;
  private outputs: readonly string[] | undefined;
  private task: EvidenceRun["task"] = null;
  private startedAt = "";
  private functionCoverageDigest?: string;
  private selected = new Map<string, { readonly digest: string; readonly filtered: boolean }>();

  constructor(private readonly options: Options) {}

  onTestRunStart(specifications: readonly TestSpecification[]): void {
    this.startedAt = new Date().toISOString();
    delete this.functionCoverageDigest;
    const project = process.env["NX_TASK_TARGET_PROJECT"];
    const target = process.env["NX_TASK_TARGET_TARGET"];
    const configuration = process.env["NX_TASK_TARGET_CONFIGURATION"];
    this.task =
      project === this.options.project && target !== undefined && target.length > 0
        ? { project, target, ...(configuration ? { configuration } : {}) }
        : null;
    this.outputs = this.resolveRuntimeOutputs();
    this.inputs = captureEvidenceInputs(this.options.repoRoot, {
      runtimeMode: this.options.runtimeMode,
      runtimeOutputs: this.outputs,
    });
    const expectedRevision = process.env["AXM_WORKSPACE_OPERATION_COVERAGE"];
    if (expectedRevision && expectedRevision !== "1" && this.inputs.revision !== expectedRevision)
      throw new Error("The requested workspace coverage SHA differs from the checked-out source.");
    this.selected = new Map(
      specifications.map((specification) => [
        specification.moduleId,
        {
          digest: digestContent(fs.readFileSync(specification.moduleId)),
          filtered:
            specification.testNamePattern !== undefined ||
            (specification.testLines?.length ?? 0) > 0 ||
            (specification.testIds?.length ?? 0) > 0 ||
            (specification.testTagsFilter?.length ?? 0) > 0,
        },
      ]),
    );
    // An interrupted replacement run cannot leave yesterday's receipt looking current.
    fs.mkdirSync(this.options.outputDirectory, { recursive: true });
    fs.rmSync(path.join(this.options.outputDirectory, "evidence.json"), { force: true });
  }

  onCoverage(coverage: unknown): void {
    // Vitest reports its native V8 map before onTestRunEnd. Bind that exact map
    // to the same revision, source digest, runtime outputs and test outcomes.
    if (!process.env["AXM_WORKSPACE_OPERATION_COVERAGE"]) return;
    const content = JSON.stringify(coverage);
    if (!content) throw new Error("Vitest supplied no native coverage map.");
    fs.writeFileSync(path.join(this.options.outputDirectory, "workspace-functions.json"), content);
    this.functionCoverageDigest = digestContent(content);
  }

  onTestRunEnd(
    modules: readonly TestModule[],
    errors: readonly unknown[],
    reason: "passed" | "failed" | "interrupted",
  ): void {
    if (this.inputs === undefined) return;
    const inputsAfter = captureEvidenceInputs(this.options.repoRoot, {
      runtimeMode: this.options.runtimeMode,
      runtimeOutputs: this.outputs,
    });
    const relative = (file: string): string =>
      path.relative(this.options.repoRoot, file).split(path.sep).join("/");
    const run: EvidenceRun = {
      format: 3,
      ...(this.functionCoverageDigest
        ? { functionCoverageDigest: this.functionCoverageDigest }
        : {}),
      suite: this.options.suite,
      task: this.task,
      startedAt: this.startedAt,
      finishedAt: new Date().toISOString(),
      inputs: this.inputs,
      inputsStable:
        sameEvidenceInputs(this.inputs, inputsAfter) &&
        (!process.env["AXM_WORKSPACE_OPERATION_COVERAGE"] ||
          this.inputs.revision === inputsAfter.revision),
      environment: {
        node: process.version,
        platform: process.platform,
        architecture: process.arch,
      },
      selection: [...this.selected.keys()].map(relative).sort(),
      complete: reason !== "interrupted",
      unhandledErrors: errors.length,
      files: modules.map((module) => {
        const tests = [...module.children.allTests()];
        const count = (state: "passed" | "failed" | "skipped" | "pending"): number =>
          tests.filter((test) => test.result().state === state).length;
        const selected = this.selected.get(module.moduleId);
        return {
          source: relative(module.moduleId),
          owner: this.options.project,
          purpose: filePurpose(tests),
          contentDigest: selected?.digest ?? "uncollected",
          tests: tests.length,
          passed: count("passed"),
          passedCases: tests
            .filter((test) => test.result().state === "passed")
            .map((test) => test.fullName),
          failed: count("failed"),
          skipped: count("skipped"),
          pending: count("pending"),
          moduleFailed: module.state() === "failed",
          filtered: selected?.filtered ?? true,
        };
      }),
    };
    const destination = path.join(this.options.outputDirectory, "evidence.json");
    fs.writeFileSync(`${destination}.tmp`, `${JSON.stringify(run, null, 2)}\n`);
    fs.renameSync(`${destination}.tmp`, destination);
  }

  /**
   * The cached graph is current inside `nx run`. Missing graph or execution
   * identity remains unresolved, so the verdict cannot call the receipt fresh.
   */
  private resolveRuntimeOutputs(): readonly string[] | undefined {
    if (this.options.runtimeMode === "source") return [];
    if (this.task === null) return undefined;
    try {
      return resolveEvidenceRuntimeOutputs(readCachedProjectGraph(), this.task);
    } catch (error) {
      console.error(
        `Execution evidence could not resolve runtime outputs from the cached project graph: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return undefined;
    }
  }
}
