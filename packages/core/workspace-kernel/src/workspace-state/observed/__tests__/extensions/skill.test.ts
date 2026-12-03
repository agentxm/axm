/**
 * Skill subject module tests: Pack-member rows shaped from the bindings the
 * desired-state graph decided.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions/common";
import { decodedSettings } from "../../__fixtures__/decoders.js";
import { makeAgentDirOccurrence } from "../../__fixtures__/occurrences.js";
import { makeSkillExtensionsApi } from "../../extensions/skill.js";

describe("makeSkillExtensionsApi", () => {
  it.effect("packMemberRows shapes the members the graph bound with their activation", () =>
    Effect.gen(function* () {
      const settings = yield* decodedSettings({
        skills: { alpha: { source: "github:owner/alpha", enabled: true } },
      }).pipe(Effect.orDie);
      const api = yield* makeSkillExtensionsApi({
        scope: "project",
        loaders: {
          settings: Effect.succeed(Option.some(settings)),
          lockfile: Effect.succeed(Option.none()),
        },
        scanners: {
          canonical: Effect.succeed([]),
          agentDir: Effect.succeed([
            makeAgentDirOccurrence({
              scope: "project",
              type: "skill",
              agentId: "claude-code",
              name: "review",
              contentLocation: "/ws/.claude/skills/review",
            }),
          ]),
        },
      });
      const pack = { key: { scope: "project", type: "pack", name: "team-pack" } } as const;
      const rows = yield* api.packMemberRows([
        { name: decodeExtensionNameSync("review"), pack, enabled: false },
        // A member a declared entry also acquires has a direct row already.
        { name: decodeExtensionNameSync("alpha"), pack, enabled: true },
      ]);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.key.name).toBe("review");
      expect(rows[0]?.installationOrigin._tag).toBe("pack-member");
      expect(rows[0]?.activation).toBe("disabled");
      expect(rows[0]?.actual).toHaveLength(1);
    }),
  );
});
