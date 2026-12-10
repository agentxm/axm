import { expect, it } from "@effect/vitest";
import * as ts from "typescript";
import {
  implementationWitness,
  participation,
} from "../benchmarks/workspace-observation-participation.js";

it("requires execution of the selected function body even when a sibling on the same source line ran", () => {
  const file = ts.createSourceFile(
    "/fixture/reader.ts",
    "const one = () => 1, two = () => 2;",
    ts.ScriptTarget.Latest,
    true,
  );
  const statement = file.statements[0];
  if (!statement || !ts.isVariableStatement(statement))
    throw new Error("Missing test declarations.");
  const [one, two] = statement.declarationList.declarations;
  if (!one || !two) throw new Error("Missing test functions.");
  const first = implementationWitness("/fixture", "reader/one", one);
  const second = implementationWitness("/fixture", "reader/two", two);
  if (first.kind !== "function" || second.kind !== "function")
    throw new Error("Missing function locations.");
  const measured = new Map([
    [
      first.source,
      [
        { suite: "reader", declaration: first.start, body: first.body, count: 4 },
        { suite: "reader", declaration: second.start, body: second.body, count: 0 },
      ],
    ],
  ]);
  expect(participation(first, measured, () => true).observed).toBe(true);
  expect(participation(second, measured, () => true).observed).toBe(false);
  expect(participation({ ...first, source: "different.ts" }, measured, () => true).observed).toBe(
    false,
  );
});

it("requires a deferred operation body to execute after the public function constructs its Effect", () => {
  const file = ts.createSourceFile(
    "/fixture/read.ts",
    "const read = () => Effect.gen(function* () { return 1 });",
    ts.ScriptTarget.Latest,
    true,
  );
  const statement = file.statements[0];
  if (!statement || !ts.isVariableStatement(statement)) throw new Error("Missing operation.");
  const definition = statement.declarationList.declarations[0];
  if (!definition) throw new Error("Missing declaration.");
  const witness = implementationWitness("/fixture", "query/read", definition);
  if (witness.kind !== "function" || !witness.deferred)
    throw new Error("Missing Effect execution.");
  const constructed = {
    suite: "feature",
    declaration: witness.start,
    body: witness.body,
    count: 4,
  };
  const executed = {
    suite: "feature",
    declaration: witness.deferred.start,
    body: witness.deferred.body,
    count: 0,
  };
  const measured = new Map([[witness.source, [constructed, executed]]]);
  expect(participation(witness, measured, () => true).observed).toBe(false);
  executed.count = 1;
  expect(participation(witness, measured, () => true).observed).toBe(true);
});
