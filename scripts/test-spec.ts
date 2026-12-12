/**
 * Run executable specifications, optionally selected by stable requirement
 * identity, then enforce the fast-suite performance budget.
 *
 * Usage:
 *   bun test-spec.ts                                     # every specification, in its owner's test target
 *   bun test-spec.ts --requirement <id> [<id> ...]       # exactly the evidence for these requirements
 *   bun test-spec.ts --class <class>                     # every specification of one review lens
 *   bun test-spec.ts --characteristic <characteristic>   # every specification measuring one characteristic
 *
 * Selection arguments are consumed here. Each selected specification resolves
 * through workspace discovery to its owner project and project-relative file,
 * and one `nx run <owner>:test --args="<files>"` runs per owner; every other
 * flag is forwarded verbatim to those Nx invocations, so runner flags such as
 * `--skip-nx-cache` reach Nx. A flag that takes a separate value must use the
 * `--flag=value` form, because a bare value would be read as a requirement
 * identity. An unknown identity, an empty selection, or a duplicate identity
 * in the corpus fails before anything runs.
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import * as Console from "effect/Console";
import { VerificationFailed, VerificationCommandFailed } from "./verification-process.js";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { specificationTarget } from "./specification-targets.js";
import { checkSpecificationBudget } from "./check-spec-budget-lib.js";
import { formatIssue, type CatalogSpecification } from "./specification-catalog-lib.js";
import { discoverSpecifications, readWorkspace } from "./workspace-discovery.js";

const scriptsRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = path.resolve(scriptsRoot, "..");

const rawArguments = process.argv.slice(2);

const run = Effect.gen(function* () {
  const requirementIds: string[] = [];
  const forwardedArguments: string[] = [];
  let selectedClass: string | undefined;
  let selectedCharacteristic: string | undefined;

  const readSelectionValue = Effect.fnUntraced(function* (
    flag: string,
    index: number,
    example: string,
  ) {
    const value = rawArguments[index];
    if (value === undefined || value.startsWith("-")) {
      return yield* new VerificationFailed({
        detail: `${flag} requires a value, for example ${flag} ${example}.`,
      });
    }
    return value;
  });

  for (let index = 0; index < rawArguments.length; index += 1) {
    const argument = rawArguments[index];
    if (argument === undefined) {
      continue;
    }
    if (argument === "--class") {
      index += 1;
      selectedClass = yield* readSelectionValue(argument, index, "quality");
      continue;
    }
    if (argument === "--characteristic") {
      index += 1;
      selectedCharacteristic = yield* readSelectionValue(argument, index, "performance");
      continue;
    }
    if (argument === "--requirement") {
      // Requirement identities follow as positional arguments.
      continue;
    }
    if (argument.startsWith("-")) {
      forwardedArguments.push(argument);
      continue;
    }
    requirementIds.push(argument);
  }

  const workspace = yield* readWorkspace;
  const discovered = yield* Effect.try({
    try: () => discoverSpecifications(workspace),
    catch: (cause) => new VerificationFailed({ detail: "Cannot discover specifications.", cause }),
  });
  const discoveryErrors = discovered.issues.filter((issue) => issue.severity === "error");
  if (discoveryErrors.length > 0) {
    for (const issue of discoveryErrors) yield* Console.error(formatIssue(issue));
    return yield* new VerificationFailed({
      detail: "Specification discovery failed; selection requires one canonical file per identity.",
    });
  }
  const corpus = discovered.specifications.map((entry) => entry.specification);

  const hasSelection =
    selectedClass !== undefined ||
    selectedCharacteristic !== undefined ||
    requirementIds.length > 0;
  let selected: readonly CatalogSpecification[] = corpus;
  if (selectedClass !== undefined || selectedCharacteristic !== undefined) {
    selected = corpus.filter(
      (entry) =>
        (selectedClass === undefined || entry.metadata.class === selectedClass) &&
        (selectedCharacteristic === undefined ||
          entry.metadata.characteristic === selectedCharacteristic),
    );
    if (selected.length === 0) {
      const selection = [
        selectedClass !== undefined ? `class "${selectedClass}"` : undefined,
        selectedCharacteristic !== undefined
          ? `characteristic "${selectedCharacteristic}"`
          : undefined,
      ]
        .filter((entry) => entry !== undefined)
        .join(" and ");
      return yield* new VerificationFailed({
        detail: `No specifications with ${selection} are registered.`,
      });
    }
  } else if (requirementIds.length > 0) {
    const byRequirement = new Map(corpus.map((entry) => [entry.metadata.requirement, entry]));
    const chosen: CatalogSpecification[] = [];
    for (const requirementId of requirementIds) {
      const specification = byRequirement.get(requirementId);
      if (specification === undefined) {
        return yield* new VerificationFailed({
          detail: `Unknown requirement identity: ${requirementId}\nKnown identities are listed in specifications/catalog.md.\nPass runner flags that take a value as --flag=value.`,
        });
      }
      chosen.push(specification);
    }
    selected = chosen;
  }

  /** Batch by execution target so isolated performance cases keep their own runner. */
  const batches = new Map<
    string,
    { readonly owner: string; readonly target: string; readonly files: string[] }
  >();
  for (const specification of selected) {
    const owner = workspace.projects.find((project) => project.name === specification.owner);
    if (owner === undefined) {
      return yield* new VerificationFailed({
        detail: `Owner project ${specification.owner} is not in the workspace.`,
      });
    }
    const relative =
      owner.root === "" ? specification.source : specification.source.slice(owner.root.length + 1);
    const target = specificationTarget(
      Object.keys(owner.targets),
      specification.metadata.characteristic,
    );
    const key = `${owner.name}:${target}`;
    const batch = batches.get(key) ?? { owner: owner.name, target, files: [] };
    batch.files.push(relative);
    batches.set(key, batch);
  }

  const commonArguments = [
    ...(forwardedArguments.some((argument) => argument.startsWith("--outputStyle"))
      ? []
      : ["--outputStyle=static"]),
    ...forwardedArguments,
  ];

  const runNx = Effect.fnUntraced(function* (nxArguments: readonly string[]) {
    const child = yield* ChildProcess.make("pnpm", ["exec", "nx", ...nxArguments], {
      cwd: repoRoot,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      forceKillAfter: "5 seconds",
    });
    const status = yield* child.exitStatus;
    if (status._tag === "Signaled" || status.code !== 0)
      return yield* new VerificationCommandFailed({
        command: "pnpm exec nx",
        status,
        stdout: "",
        stderr: "",
      });
  }, Effect.scoped);

  if (hasSelection) {
    for (const [key, batch] of [...batches].sort(([left], [right]) => left.localeCompare(right))) {
      yield* runNx(["run", key, `--args=${batch.files.join(" ")}`, ...commonArguments]);
    }
  } else {
    // Each target retains its dependency graph and runner configuration. Separate
    // invocations prevent the isolated performance runner competing with other suites.
    for (const target of [...new Set([...batches.values()].map((batch) => batch.target))].sort()) {
      yield* runNx([
        "run-many",
        "-t",
        target,
        "--projects",
        [...batches.values()]
          .filter((batch) => batch.target === target)
          .map((batch) => batch.owner)
          .sort()
          .join(","),
        "--args=.spec.ts",
        "--nxBail",
        ...commonArguments,
      ]);
    }
  }

  // Filtered feedback runs retain the selected target's ordinary verdict.
  if (!hasSelection) {
    const report = yield* Effect.try({
      try: () => checkSpecificationBudget(repoRoot, batches),
      catch: (cause) => new VerificationFailed({ detail: String(cause), cause }),
    });
    yield* Console.log(report);
  }
});
NodeRuntime.runMain(
  run.pipe(
    Effect.catchTag("VerificationCommandFailed", ({ status }) =>
      Effect.sync(() => {
        process.exitCode = status._tag === "Exited" ? status.code : 1;
      }),
    ),
    Effect.provide(NodeServices.layer),
  ),
);
