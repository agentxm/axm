import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";

import {
  knowledgeDocument,
  knowledgeQueryOptions,
  makeKnowledgeSpecWorkspace,
} from "../../../test-support/knowledge-harness.js";
import { makeVerbosityLayer } from "../../../cli-flags/index.js";
import { handleKnowledgeConceptGet } from "./get.js";
import { handleKnowledgeConceptQuery } from "./query.js";
import { handleKnowledgeConceptRelated } from "./related.js";
import { handleKnowledgeConceptResolve } from "./resolve.js";

describe("Safe human Knowledge output", () => {
  const commands = [
    { name: "get", run: () => handleKnowledgeConceptGet("@acme/knowledge/platform#session") },
    {
      name: "get raw",
      run: () => handleKnowledgeConceptGet("@acme/knowledge/platform#session", { raw: true }),
    },
    { name: "query", run: () => handleKnowledgeConceptQuery("project", knowledgeQueryOptions) },
    { name: "related", run: () => handleKnowledgeConceptRelated("@acme/knowledge/platform#root") },
  ];
  for (const command of commands)
    it.effect(command.name, () => {
      const workspace = makeKnowledgeSpecWorkspace({
        machine: false,
        screen: { kind: "human", columns: 240 },
        bundles: [
          {
            name: "platform",
            documents: {
              "session.md": knowledgeDocument("# Session \u001b[31mCafé\u202e\n\nOrdinary text.\n"),
              "root.md": knowledgeDocument("# Root\n\n[Session](session.md)\n"),
            },
          },
        ],
      });
      return workspace.provide(
        Effect.gen(function* () {
          yield* command.run();
          const output = workspace.streams?.lines("stdout").join("\n");
          expect(output).toContain("Café");
          expect(output).toContain("\\u{001b}");
          expect(output).toContain("\\u{202e}");
          expect(output).not.toContain("\u001b");
          expect(output).not.toContain("\u202e");
          if (command.name === "get") {
            expect(output).toContain("\n\nOrdinary text.");
            expect(output).not.toContain("description:");
          }
        }).pipe(Effect.ensuring(Effect.sync(workspace.cleanup))),
      );
    });

  it.effect("keeps related references on a narrow terminal", () => {
    const workspace = makeKnowledgeSpecWorkspace({
      machine: false,
      screen: { kind: "human", columns: 40 },
      bundles: [
        {
          name: "platform",
          documents: {
            "root.md": knowledgeDocument("# Root\n\n[Session](session.md)\n"),
            "session.md": knowledgeDocument("# Session\n"),
          },
        },
      ],
    });
    return workspace.provide(
      Effect.gen(function* () {
        yield* handleKnowledgeConceptRelated("@acme/knowledge/platform#root");
        const output = workspace.streams?.lines("stdout").join("\n");
        expect(output).toContain("@acme/knowledge/platform#session");
        expect(output).toContain("1 related concept");
      }).pipe(Effect.ensuring(Effect.sync(workspace.cleanup))),
    );
  });

  for (const level of ["normal", "verbose"] as const)
    it.effect(`shows the page size and offers a continuation at ${level} verbosity`, () => {
      const workspace = makeKnowledgeSpecWorkspace({
        machine: false,
        screen: { kind: "human", columns: 100 },
        bundles: [
          {
            name: "platform",
            documents: {
              "session-one.md": knowledgeDocument("# Session one\n"),
              "session-two.md": knowledgeDocument("# Session two\n"),
            },
          },
        ],
      });
      return workspace.provide(
        Effect.gen(function* () {
          yield* handleKnowledgeConceptQuery("project", {
            ...knowledgeQueryOptions,
            expression: "Session",
            tags: ["fixture"],
            resultLimit: 1,
          }).pipe(Effect.provide(makeVerbosityLayer(level)));
          const output = workspace.streams?.lines("stdout").join("\n");
          expect(output).toContain("Showing 1 of 2 matching concepts");
          if (level === "verbose") {
            expect(output).toMatch(
              /axm knowledge concepts query --tag fixture --limit 1 --cursor \S+ Session/,
            );
          } else {
            expect(output).toContain("Next page command with --verbose");
            expect(output).not.toContain("--cursor");
          }
        }).pipe(Effect.ensuring(Effect.sync(workspace.cleanup))),
      );
    });

  it.effect("resolve renders both ambiguous authored titles as inert text", () => {
    const workspace = makeKnowledgeSpecWorkspace({
      machine: false,
      screen: { kind: "human", columns: 240 },
      bundles: [
        {
          name: "platform",
          documents: {
            "session-one.md": knowledgeDocument("# Session \u001b[31mCafé one\u202e\n"),
            "session-two.md": knowledgeDocument("# Session \u001b[32mCafé two\u202e\n"),
          },
        },
      ],
    });
    return workspace.provide(
      Effect.gen(function* () {
        const exit = yield* Effect.exit(handleKnowledgeConceptResolve("Session", true));
        expect(exit).toEqual(Exit.succeed({ _tag: "ProcessOutcome", exitCode: 6 }));
        const output = workspace.streams?.lines("stdout").join("\n");
        expect(output).toContain("Café one");
        expect(output).toContain("Café two");
        expect(output).toContain("session-one");
        expect(output).toContain("session-two");
        expect(output).toContain("\\u{001b}");
        expect(output).toContain("\\u{202e}");
        expect(output).not.toContain("\u001b");
        expect(output).not.toContain("\u202e");
      }).pipe(Effect.ensuring(Effect.sync(workspace.cleanup))),
    );
  });
});
