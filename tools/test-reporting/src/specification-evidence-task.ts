/** Nx owns prerequisite resolution; receipts only observe the resolved artifacts. */
import type { ProjectGraph, Target } from "@nx/devkit";
import { createTaskGraph } from "nx/src/tasks-runner/create-task-graph";

/**
 * Collect sorted, unique prerequisite outputs for a configured Nx target. An unknown target
 * or configuration yields undefined. Errors constructing the task graph propagate. This
 * adapter uses the installed Nx builder because Devkit lacks a public task-graph constructor.
 *
 * @example
 * ```ts
 * import { resolveEvidenceRuntimeOutputs } from "@agentxm/test-reporting/specification-evidence-task";
 * declare const graph: Parameters<typeof resolveEvidenceRuntimeOutputs>[0];
 * resolveEvidenceRuntimeOutputs(graph, { project: "cli", target: "test" });
 * ```
 */
export const resolveEvidenceRuntimeOutputs = (
  graph: ProjectGraph,
  target: Target,
): readonly string[] | undefined => {
  const project = graph.nodes[target.project];
  const configured = project?.data.targets?.[target.target];
  if (
    configured === undefined ||
    (target.configuration !== undefined &&
      configured.configurations?.[target.configuration] === undefined)
  )
    return undefined;

  const tasks = createTaskGraph(
    graph,
    {},
    [target.project],
    [target.target],
    target.configuration,
    {},
  );
  const outputs = Object.values(tasks.tasks).flatMap((task) =>
    task.target.project === target.project && task.target.target === target.target
      ? []
      : task.outputs,
  );
  return [...new Set(outputs)].sort();
};
