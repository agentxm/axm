/** Real Knowledge selections over the same project and corpus, with one independently edited concept. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { fixtureFailure } from "./observability-contract.js";
import type { ObservabilityScenario } from "./observability-fixtures.js";

export const knowledgeQueryCases = [
  "selection/knowledge-query",
  "selection/knowledge-query-combined",
  "selection/knowledge-query-changed",
] as const;
export const conceptRelative = "knowledge/bench-authored/src/architecture.md";
const bundle = "@acme/knowledge/bench-authored";
const ref = bundle + "#architecture";
const filters = [
  "--field",
  "title=architecture",
  "--property",
  "/audience=agents",
  "--metadata",
  "kind=concept",
  "--lifecycle",
  "status=stable",
  "--tag",
  "architecture",
  "--bundle",
  bundle,
  "--kind",
  "concept",
  "--status",
  "stable",
  "--limit",
  "1",
  "--passages",
  "1",
  "--passage-length",
  "64",
];

export const knowledgeObservationScenarios = (
  base: ObservabilityScenario,
): ReadonlyArray<ObservabilityScenario> =>
  knowledgeQueryCases.map((id, index) => ({
    ...base,
    id,
    args: ["knowledge", "concepts", "query", "architecture", ...(index === 0 ? [] : filters)],
    prepare: (fixture) =>
      Effect.sync(() => {
        const target = path.join(fixture.workspace, conceptRelative);
        fs.writeFileSync(
          target,
          [
            "---",
            "id: architecture",
            "type: concept",
            "status: stable",
            "tags: [architecture]",
            "audience: " + (index === 2 ? "maintainers" : "agents"),
            "---",
            "# Architecture",
            "",
            "Review evidence before changing architecture.",
            "",
          ].join("\n"),
        );
      }),
    verify: ({ stdout }) =>
      Effect.gen(function* () {
        const doc = yield* Schema.decodeUnknownEffect(
          Schema.fromJsonString(
            Schema.Struct({
              ok: Schema.Literal(true),
              result: Schema.Struct({
                count: Schema.Int,
                items: Schema.Array(
                  Schema.Struct({
                    ref: Schema.Struct({ bundle: Schema.String, conceptId: Schema.String }),
                  }),
                ),
              }),
            }),
          ),
        )(stdout);
        const expected = index === 2 ? [] : [ref];
        const actual = doc.result.items.map((item) => item.ref.bundle + "#" + item.ref.conceptId);
        if (
          doc.result.count !== expected.length ||
          JSON.stringify(actual) !== JSON.stringify(expected)
        )
          return yield* fixtureFailure(
            "The selected concept did not match its actual documents: " +
              JSON.stringify(doc.result),
          );
        return {
          assertions: [
            "The exact corpus match follows its authored metadata, lexical selection and pagination.",
          ],
        };
      }),
  }));
