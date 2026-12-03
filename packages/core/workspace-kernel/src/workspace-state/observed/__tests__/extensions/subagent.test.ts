/**
 * Subagent subject module tests.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { decodedSettings } from "../../__fixtures__/decoders.js";
import { makeAgentDirOccurrence, makeCanonicalOccurrence } from "../../__fixtures__/occurrences.js";
import { makeSubagentExtensionsApi } from "../../extensions/subagent.js";

describe("makeSubagentExtensionsApi", () => {
  it.effect("a disabled direct Subagent claims native files only by its own name", () =>
    Effect.gen(function* () {
      const settings = yield* decodedSettings({
        subagents: { reviewer: { source: "workspace", enabled: false } },
      }).pipe(Effect.orDie);
      const api = yield* makeSubagentExtensionsApi({
        scope: "project",
        loaders: {
          settings: Effect.succeed(Option.some(settings)),
          lockfile: Effect.succeed(Option.none()),
        },
        scanners: {
          canonical: Effect.succeed([
            makeCanonicalOccurrence({
              scope: "project",
              type: "subagent",
              origin: "canonical-axm",
              owner: "@owner",
              name: "reviewer",
              contentLocation: "/ws/subagents/reviewer",
            }),
          ]),
          agentDir: Effect.succeed([
            makeAgentDirOccurrence({
              scope: "project",
              type: "subagent",
              agentId: "codex",
              name: "reviewer",
              contentLocation: "/ws/.codex/agents/reviewer.toml",
              singleFile: true,
            }),
            makeAgentDirOccurrence({
              scope: "project",
              type: "subagent",
              agentId: "codex",
              name: "research",
              contentLocation: "/ws/.codex/agents/research.toml",
              singleFile: true,
            }),
          ]),
        },
      });
      const installed = yield* api.installed;
      expect(installed).toHaveLength(1);
      expect(installed[0]?.activation).toBe("disabled");
      expect(installed[0]?.actual).toHaveLength(2);
      expect((yield* api.unmanaged).map((row) => row.key.name)).toEqual(["research"]);
    }),
  );
});
