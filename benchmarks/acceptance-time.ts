import * as path from "node:path";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import { runVerificationCommand, VerificationFailed } from "../scripts/verification-process.js";
import { readWorkspace, type Workspace } from "../scripts/workspace-discovery.js";

export const acceptanceLimitSeconds = 360;

// Read the native reverse links. A procedure's position carries no meaning.
const inventory = Schema.Struct({
  schema_version: Schema.Literal(1),
  complete: Schema.Literal(true),
  files: Schema.Array(
    Schema.Struct({
      path: Schema.String,
      declarations: Schema.Array(
        Schema.Struct({
          name: Schema.String,
          location: Schema.Struct({ path: Schema.String, element: Schema.String }),
        }),
      ),
    }),
  ),
});

export const acceptanceFiles = (input: string) => {
  const { files } = Schema.decodeUnknownSync(Schema.fromJsonString(inventory))(input);
  const selected = new Set<string>();
  const byRequirement = new Map<string, Array<{ file: string; name: string }>>();
  for (const file of files) {
    if (!file.path.endsWith(".test.ts")) continue;
    for (const { name, location } of file.declarations) {
      if (location.element !== "verification" || !location.path.endsWith(".requirement.spec.md"))
        continue;
      const procedures = byRequirement.get(location.path) ?? [];
      procedures.push({ file: file.path, name });
      byRequirement.set(location.path, procedures);
    }
  }
  if (!byRequirement.size) throw new Error("No acceptance examples found");
  for (const [requirement, procedures] of byRequirement) {
    const choices = procedures.filter(({ name }) =>
      procedures.length === 1 ? !name.startsWith("Additional ") : name.startsWith("Acceptance "),
    );
    const file = choices[0]?.file;
    if (choices.length !== 1 || !file)
      throw new Error(`Expected one acceptance test for ${requirement}`);
    if (selected.has(file)) throw new Error(`Duplicate acceptance file ${file}`);
    selected.add(file);
  }
  return selected;
};

export const measureAcceptance = (
  selected: ReadonlySet<string>,
  workspace: Pick<Workspace, "root" | "ownerOf" | "read">,
) => {
  const reports = new Map<string, string>();
  for (const file of selected) {
    const owner = workspace.ownerOf(path.relative(workspace.root, file));
    if (!owner) throw new Error(`Missing test owner for ${file}`);
    // Vitest writes paths relative to each project's root. The scripts
    // suite uses its source directory, and performance runs separately.
    if (owner.name === "axm") reports.set("scripts", owner.sourceRoot);
    else reports.set(owner.name, owner.root);
    if (owner.name === "cli-e2e") reports.set("cli-e2e-performance", owner.root);
  }
  const missing = new Set(selected);
  let seconds = 0;
  for (const [suite, root] of reports) {
    const xml = workspace.read(`test-results/${suite}/junit.xml`);
    for (const [tag] of xml.matchAll(/<testsuite\b[^>]*>/gu)) {
      const name = /\sname="([^"]+)"/u.exec(tag)?.[1];
      if (!name) continue;
      const file = path.resolve(workspace.root, root, name);
      if (!selected.has(file)) continue;
      if (!missing.delete(file)) throw new Error(`Duplicate timing for ${file}`);
      const time = /\stime="([^"]+)"/u.exec(tag)?.[1];
      if (!time || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu.test(time) || !Number.isFinite(Number(time)))
        throw new Error(`Invalid timing for ${file}`);
      seconds += Number(time);
    }
  }
  if (missing.size) throw new Error(`Missing timings for ${[...missing].join(", ")}`);
  const summary = `${selected.size} acceptance files took ${seconds.toFixed(3)}s of aggregate work (limit ${acceptanceLimitSeconds}s).`;
  if (seconds > acceptanceLimitSeconds) throw new Error(summary);
  return summary;
};

if (import.meta.main) {
  NodeRuntime.runMain(
    Effect.gen(function* () {
      const workspace = yield* readWorkspace;
      const { stdout } = yield* runVerificationCommand(
        ChildProcess.make("dotspec", ["sources", "--json"]),
      );
      const summary = yield* Effect.try({
        try: () => measureAcceptance(acceptanceFiles(stdout), workspace),
        catch: (cause) => new VerificationFailed({ detail: String(cause), cause }),
      });
      yield* Console.log(summary);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
}
