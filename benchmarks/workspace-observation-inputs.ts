/** Attribute the inputs of dispatched source cases using the registered command's public grammar. */
import * as path from "node:path";
import * as fs from "node:fs";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import { runVerificationCommand } from "../scripts/verification-process.js";
import { parseSpecificationFile } from "../scripts/specification-catalog-lib.js";
import type { ObservabilityScenario } from "./observability-fixtures.js";

const bindingFields = {
  when: Schema.optionalKey(Schema.String),
  requirements: Schema.optionalKey(Schema.Array(Schema.String)),
  openTopics: Schema.optionalKey(Schema.Array(Schema.String)),
};
const help = Schema.Struct({ aliases: Schema.Array(Schema.String), type: Schema.String });
const allocationSchema = Schema.fromJsonString(
  Schema.Struct({
    routes: Schema.Record(
      Schema.String,
      Schema.Struct({
        flags: Schema.Array(Schema.Struct({ name: Schema.String, rawHelp: help })),
        arguments: Schema.Array(Schema.Struct({ name: Schema.String })),
        parameterBindings: Schema.Array(
          Schema.Struct({ parameters: Schema.Array(Schema.String), ...bindingFields }),
        ),
      }),
    ),
    globals: Schema.Record(
      Schema.String,
      Schema.Struct({ rawHelp: help, bindings: Schema.Array(Schema.Struct(bindingFields)) }),
    ),
  }),
);
type Allocation = typeof allocationSchema.Type;
export const readCommandAllocation = (repo: string) =>
  Schema.decodeUnknownSync(allocationSchema)(
    fs.readFileSync(
      path.join(repo, "apps/cli/src/test-support/command-behavior-allocation.json"),
      "utf8",
    ),
  );
const requirementFiles = Effect.fnUntraced(function* (repo: string) {
  const mapped = new Map<string, string>();
  const { stdout: tracked } = yield* runVerificationCommand(
    ChildProcess.make(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "*.spec.ts"],
      { cwd: repo },
    ),
  );
  for (const source of tracked.split("\0").filter(Boolean)) {
    const file = path.join(repo, source);
    if (!fs.existsSync(file)) continue;
    const spec = parseSpecificationFile(fs.readFileSync(file, "utf8"), source).specification;
    if (spec !== undefined) mapped.set(spec.metadata.requirement, source);
  }
  return mapped;
});
type Route = Allocation["routes"][string];
type Binding = Route["parameterBindings"][number];

const owner = (owners: ReadonlyMap<string, string>, binding: Binding) => ({
  when: binding.when,
  openTopics: binding.openTopics,
  requirements: (binding.requirements ?? []).map((requirement) => {
    return { requirement, source: owners.get(requirement) };
  }),
});

type Invocation = Pick<ObservabilityScenario, "id" | "command" | "args" | "json">;
const supplied = (scenario: Invocation, route: Route, globals: Allocation["globals"]) => {
  const grammar = new Map<string, { name: string; takesValue: boolean }>();
  for (const { name, rawHelp } of [
    ...route.flags,
    ...Object.entries(globals).map(([name, value]) => ({ name, rawHelp: value.rawHelp })),
  ]) {
    for (const spelling of [name, ...rawHelp.aliases])
      grammar.set(spelling, { name, takesValue: rawHelp.type !== "boolean" });
  }
  // Global flags can precede the command, including -C with a required operand.
  const words = scenario.command.split(" ").filter(Boolean);
  let routeIndex = 0;
  const args = [
    ...scenario.args,
    ...(scenario.json === false ? [] : ["--json"]),
    "--non-interactive",
  ];
  const options = new Set<string>();
  let positional = 0;
  for (let index = 0; index < args.length; index++) {
    const word = args[index];
    if (word === undefined) continue;
    if (word === "--") {
      positional += args.length - index - 1;
      break;
    }
    if (!word.startsWith("-")) {
      if (routeIndex < words.length && word === words[routeIndex]) routeIndex++;
      else positional++;
      continue;
    }
    const separator = word.indexOf("=");
    const spelling = (separator < 0 ? word : word.slice(0, separator)).replace(/^-+/u, "");
    const flag =
      grammar.get(spelling) ??
      (spelling.startsWith("no-") && grammar.get(spelling.slice(3))?.takesValue === false
        ? grammar.get(spelling.slice(3))
        : undefined);
    if (flag === undefined) continue;
    options.add(flag.name);
    if (flag.takesValue && separator < 0) index++;
  }
  return { options, positional };
};

export const inputCoverage = Effect.fnUntraced(function* (
  repo: string,
  allocation: Allocation,
  scenarios: ReadonlyArray<Invocation>,
) {
  const owners = yield* requirementFiles(repo);
  const executions = scenarios.map((scenario) => {
    const row = allocation.routes[scenario.command];
    if (row === undefined) throw new Error("Unregistered scenario command " + scenario.command);
    return {
      id: scenario.id,
      route: scenario.command,
      ...supplied(scenario, row, allocation.globals),
    };
  });
  const flags = Object.entries(allocation.routes).flatMap(([route, row]) =>
    row.flags.map(({ name }) => ({
      route,
      flag: name,
      bindings: row.parameterBindings
        .filter((binding) => binding.parameters.includes("flag:" + name))
        .map((binding) => owner(owners, binding)),
      scenarios: executions
        .filter((run) => run.route === route && run.options.has(name))
        .map((run) => run.id),
    })),
  );
  const argumentsUsed = Object.entries(allocation.routes).flatMap(([route, row]) =>
    row.arguments.map(({ name }, ordinal) => ({
      route,
      argument: name,
      bindings: row.parameterBindings
        .filter((binding) => binding.parameters.includes("argument:" + name))
        .map((binding) => owner(owners, binding)),
      scenarios: executions
        .filter((run) => run.route === route && run.positional > ordinal)
        .map((run) => run.id),
    })),
  );
  const globalInputs = Object.entries(allocation.globals).map(([name, entry]) => ({
    flag: name,
    bindings: entry.bindings.map((binding) =>
      owner(owners, { ...binding, parameters: ["global:" + name] }),
    ),
    scenarios: executions.filter((run) => run.options.has(name)).map((run) => run.id),
  }));
  const parameterBindings = Object.entries(allocation.routes).flatMap(([route, entry]) =>
    entry.parameterBindings.map((binding) => ({
      route,
      parameters: binding.parameters,
      ...owner(owners, binding),
    })),
  );
  return { flagInputs: flags, argumentInputs: argumentsUsed, globalInputs, parameterBindings };
});
