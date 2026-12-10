/** Match native V8 function entries to the actual source implementation of each exported operation. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import * as ts from "typescript";
import { digestContent, type EvidenceRun } from "@agentxm/test-reporting/specification-evidence";
import type { NamedCase } from "./workspace-observation-direct.js";

const point = Schema.Struct({ line: Schema.Int, column: Schema.Int });
// V8 can omit a precise ending column after source-map remapping. The entry
// and body start are the two positions identifying the callable.
const range = Schema.Struct({ start: point });
type Point = typeof point.Type;
const coverage = Schema.Record(
  Schema.String,
  Schema.Struct({
    fnMap: Schema.Record(Schema.String, Schema.Struct({ decl: range, loc: range })),
    f: Schema.Record(Schema.String, Schema.Int),
  }),
);

export const functionExecutions = (repo: string, runs: ReadonlyArray<EvidenceRun>) => {
  const files = new Map<
    string,
    Array<{ suite: string; declaration: Point; body: Point; count: number }>
  >();
  for (const run of runs) {
    if (
      !run.functionCoverageDigest ||
      !run.files.every((file) => !file.moduleFailed && !file.failed && !file.filtered)
    )
      continue;
    const file = path.join(repo, "test-results", run.suite, "workspace-functions.json");
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, "utf8");
    if (digestContent(raw) !== run.functionCoverageDigest) continue;
    const measured = Schema.decodeUnknownSync(Schema.fromJsonString(coverage))(raw);
    for (const [name, result] of Object.entries(measured)) {
      const source = path.relative(repo, name);
      const rows = files.get(source) ?? [];
      for (const [id, location] of Object.entries(result.fnMap)) {
        const count = result.f[id];
        if (count !== undefined)
          rows.push({
            suite: run.suite,
            declaration: location.decl.start,
            body: location.loc.start,
            count,
          });
      }
      files.set(source, rows);
    }
  }
  return files;
};

// A factory's body is shared by distinct configured closures. Each named case invokes the
// exported instance and verifies the diagnostic that instance uniquely supplies.
const refusals: Readonly<Record<string, NamedCase>> = {
  "authoring/authoringRefused": {
    source: "apps/cli/src/failures-render-identically-on-direct-and-plan-paths.spec.ts",
    name: "renders authoring and configuration plan steps the same way",
  },
  "configuration/configurationRefused": {
    source: "apps/cli/src/failures-render-identically-on-direct-and-plan-paths.spec.ts",
    name: "renders authoring and configuration plan steps the same way",
  },
  "publishing/publishRefused": {
    source: "apps/cli/src/app-error/errors-do-not-disclose-credentials.spec.ts",
    name: "redacts URL userinfo from a Git reason in the publish result's cause",
  },
};

const coordinate = (file: ts.SourceFile, offset: number): Point => {
  const pos = file.getLineAndCharacterOfPosition(offset);
  return { line: pos.line + 1, column: pos.character };
};

const firstFunction = (
  node: ts.Node,
): ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration | undefined => {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node))
    return node;
  if (ts.isCallExpression(node)) {
    // Effect.gen(...).pipe(...) owns the body passed to gen. A subsequent pipe
    // operator is a different callable with a distinct runtime location.
    const source = firstFunction(node.expression);
    if (source) return source;
    for (const argument of node.arguments) {
      const found = firstFunction(argument);
      if (found) return found;
    }
  }
  if (
    ts.isPropertyAccessExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isAsExpression(node)
  )
    return firstFunction(node.expression);
  if (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node))
    return node.initializer && firstFunction(node.initializer);
  return undefined;
};

/** An Effect constructor allocates the program before its body runs. Track both entries. */
const deferredBody = (
  method: ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction,
) => {
  if (!method.body) return undefined;
  let returned: ts.Expression | undefined;
  if (ts.isBlock(method.body)) {
    const exits = method.body.statements.filter(ts.isReturnStatement);
    if (exits.length === 1) returned = exits[0]?.expression;
  } else returned = method.body;
  while (
    returned &&
    ts.isCallExpression(returned) &&
    ts.isPropertyAccessExpression(returned.expression) &&
    returned.expression.name.text === "pipe"
  )
    returned = returned.expression.expression;
  if (
    !returned ||
    !ts.isCallExpression(returned) ||
    !ts.isPropertyAccessExpression(returned.expression)
  )
    return undefined;
  const call = returned.expression;
  if (
    !ts.isIdentifier(call.expression) ||
    call.expression.text !== "Effect" ||
    !["gen", "sync", "suspend", "promise"].includes(call.name.text)
  )
    return undefined;
  return returned.arguments.find((arg) => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg));
};

const implementations: Readonly<Record<string, string>> = {
  "configuration/WorkspaceInitializationInteraction":
    "apps/cli/src/workspace-initialization-interaction-live.ts",
  "knowledge-query/KnowledgeIndex": "packages/core/workspace-features/src/knowledge-query/live.ts",
};

export const implementationWitness = (repo: string, key: string, definition: ts.Node) => {
  const directCase = refusals[key];
  if (directCase) return { kind: "test" as const, test: directCase };
  let node = definition;
  if (ts.isPropertySignature(definition)) {
    const split = key.lastIndexOf(".");
    const live = implementations[key.slice(0, split)];
    if (!live) throw new Error("Missing live service implementation for " + key);
    const file = ts.createSourceFile(
      path.join(repo, live),
      fs.readFileSync(path.join(repo, live), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const methods: ts.PropertyAssignment[] = [];
    const find = (candidate: ts.Node): void => {
      if (
        ts.isPropertyAssignment(candidate) &&
        ts.isIdentifier(candidate.name) &&
        candidate.name.text === key.slice(split + 1)
      )
        methods.push(candidate);
      ts.forEachChild(candidate, find);
    };
    find(file);
    if (methods.length !== 1 || !methods[0])
      throw new Error("Ambiguous service implementation for " + key);
    node = methods[0];
  }
  const method = firstFunction(node);
  if (!method?.body) throw new Error("No executable implementation location for " + key);
  const source = method.getSourceFile();
  const delayed = deferredBody(method);
  return {
    kind: "function" as const,
    source: path.relative(repo, source.fileName),
    start: coordinate(source, method.getStart()),
    body: coordinate(source, method.body.getStart()),
    ...(delayed
      ? {
          deferred: {
            start: coordinate(source, delayed.getStart()),
            body: coordinate(source, delayed.body.getStart()),
          },
        }
      : {}),
  };
};

const compare = (left: Point, right: Point) => left.line - right.line || left.column - right.column;

export const participation = (
  witness: ReturnType<typeof implementationWitness>,
  functions: ReturnType<typeof functionExecutions>,
  passed: (test: NamedCase) => boolean,
) => {
  if (witness.kind === "test") return { ...witness, observed: passed(witness.test) };
  const entries = functions.get(witness.source) ?? [];
  const matching = (position: { readonly start: Point; readonly body: Point }) =>
    entries.filter(
      (entry) =>
        compare(entry.body, position.body) === 0 ||
        (compare(entry.declaration, position.start) >= 0 &&
          compare(entry.declaration, position.body) < 0),
    );
  const executions = matching(witness);
  const deferredExecutions = witness.deferred ? matching(witness.deferred) : undefined;
  return {
    ...witness,
    executions,
    ...(deferredExecutions ? { deferredExecutions } : {}),
    observed:
      executions.some((entry) => entry.count > 0) &&
      (deferredExecutions === undefined || deferredExecutions.some((entry) => entry.count > 0)),
  };
};
