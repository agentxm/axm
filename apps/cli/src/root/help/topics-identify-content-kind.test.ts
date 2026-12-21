import { describe, expect, it } from "@effect/vitest";

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { rootCommand } from "../../app.js";
import { makeTestScreen } from "../../test-support/test-screen.js";
import { HelpIndexResultSchema, HelpTopicResultSchema, handleHelpPath } from "./command.js";

describe("Machine topic content", () => {
  it.effect("every discovered topic returns the advertised representation", () =>
    Effect.gen(function* () {
      const renderer = makeTestScreen({ machine: true });
      yield* handleHelpPath([], rootCommand).pipe(Effect.provide(renderer.layer));
      const index = yield* Schema.decodeUnknownEffect(HelpIndexResultSchema)(
        renderer.state.results[0]?.result,
      );
      expect(index.topics.length).toBeGreaterThan(0);
      expect(new Set(index.topics.map((topic) => topic.kind))).toEqual(
        new Set(["markdown", "json-schema"]),
      );
      for (const topic of index.topics) {
        const output = makeTestScreen({ machine: true });
        yield* handleHelpPath([topic.name], rootCommand).pipe(Effect.provide(output.layer));
        const result = yield* Schema.decodeUnknownEffect(HelpTopicResultSchema)(
          output.state.results[0]?.result,
        );
        expect(result.topic).toBe(topic.name);
        expect(result.kind).toBe(topic.kind);
        if (result.kind === "markdown") {
          expect(result.content.length).toBeGreaterThan(0);
          expect(result).not.toHaveProperty("schema");
        } else {
          expect(result.schema).toHaveProperty("$schema");
          expect(result).not.toHaveProperty("content");
        }
      }
    }),
  );
});
