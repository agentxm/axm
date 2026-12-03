import { describe, expect, it } from "vitest";
import type { ProjectGraph, ProjectGraphProjectNode } from "@nx/devkit";
import { resolveEvidenceRuntimeOutputs } from "./specification-evidence-task.js";

const project = (
  name: string,
  targets: NonNullable<ProjectGraphProjectNode["data"]["targets"]>,
): ProjectGraphProjectNode => ({
  name,
  type: "lib",
  data: { root: `packages/${name}`, targets },
});

const graph: ProjectGraph = {
  nodes: {
    policy: project("policy", {
      test: {
        executor: "nx:noop",
        dependsOn: ["^build", "reporter:build"],
        outputs: ["{workspaceRoot}/test-results/policy"],
      },
    }),
    model: project("model", {
      build: {
        executor: "nx:noop",
        outputs: ["{options.outputPath}"],
        options: { outputPath: "packages/model/dist" },
      },
    }),
    reporter: project("reporter", {
      build: { executor: "nx:noop", outputs: ["{projectRoot}/dist"] },
    }),
    cli: project("cli", {
      build: { executor: "nx:noop", dependsOn: ["^build"], outputs: ["{projectRoot}/dist/src"] },
    }),
  },
  dependencies: {
    policy: [{ source: "policy", target: "model", type: "static" }],
    cli: [{ source: "cli", target: "model", type: "static" }],
    model: [],
    reporter: [],
  },
};

describe("Nx execution runtime inputs", () => {
  it("uses resolved dependency outputs and excludes unrelated builds and its own receipts", () => {
    expect(resolveEvidenceRuntimeOutputs(graph, { project: "policy", target: "test" })).toEqual([
      "packages/model/dist",
      "packages/reporter/dist",
    ]);
  });
});
