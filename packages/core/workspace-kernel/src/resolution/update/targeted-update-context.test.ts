import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import {
  SHARED_MEMBER,
  SHARED_MEMBER_PIN,
  configuredRow,
  desiredConstraintOf,
  sharedMemberGraph,
} from "../../workspace-state/testing.js";
import type { DesiredExtensionNode, DesiredStateGraph } from "../../workspace-state/index.js";

import { classifyTargetedUpdate } from "./targeted-update-context.js";

const target = {
  type: "skill" as const,
  name: "review",
  fqn: "@acme/skills/review",
};

const configuredPack = (name: string, source: string) =>
  configuredRow({ type: "pack", name, source });

const graph = (
  nodes: ReadonlyArray<DesiredExtensionNode>,
  problems: DesiredStateGraph["problems"] = [],
): DesiredStateGraph => ({
  nodes,
  mcpSourceClosures: [],
  problems,
  packMembership: [],
});

type DesiredOrigin = DesiredExtensionNode["origins"][number];
type TestOrigin =
  DesiredOrigin | Omit<Extract<DesiredOrigin, { readonly type: "pack" }>, "manifestPath">;

const node = (origins: ReadonlyArray<TestOrigin>): DesiredExtensionNode => ({
  type: "skill",
  name: "review",
  identity: {
    authority: "registry",
    fqn: target.fqn,
    registry: { sourceName: undefined, endpoint: undefined },
  },
  source: origins[0]?.source ?? target.fqn,
  enabled: origins.some((origin) => origin.enabled),
  constraint: desiredConstraintOf(
    ...origins.flatMap((origin) => (origin.constraint === undefined ? [] : [origin.constraint])),
  ),
  origins: origins.map((origin) =>
    origin.type === "pack" && !("manifestPath" in origin)
      ? {
          ...origin,
          manifestPath: `/workspace/agent_extensions/${origin.pack}/pack.json`,
        }
      : origin,
  ),
});

describe("classifyTargetedUpdate", () => {
  it.effect("blocks a pack member whose source authority is workspace-authored", () =>
    Effect.gen(function* () {
      const context = yield* classifyTargetedUpdate({
        target,
        graph: graph([
          node([
            {
              type: "pack",
              pack: { authority: "registry", fqn: "@acme/packs/toolkit" },
              source: "workspace",
              constraint: "^1.0.0",
              enabled: true,
            },
          ]),
        ]),
        configuredPacks: [configuredPack("toolkit", "workspace")],
        configuredOwner: "@acme",
      });

      expect(context.public).toMatchObject({
        authority: "blocked",
        blocker: "source-authority",
      });
    }),
  );

  it.effect("treats unreadable configured pack membership as globally relevant", () =>
    Effect.gen(function* () {
      const context = yield* classifyTargetedUpdate({
        target,
        graph: graph(
          [],
          [
            {
              type: "pack-manifest-unavailable",
              pack: "@acme/packs/toolkit",
              path: "/workspace/pack.json",
              reason: "absent",
            },
          ],
        ),
        configuredPacks: [],
      });

      expect(context.public.blocker).toBe("incomplete-graph");
    }),
  );
});

describe("targeted update fingerprints", () => {
  const sources = [{ name: "primary", type: "registry", location: "https://primary.example.com" }];

  /** The shared-member context with the direct declaration spelled `declared`. */
  const contextFor = (declared: string) =>
    sharedMemberGraph(SHARED_MEMBER_PIN.inside, {
      sources,
      defaultRegistry: "primary",
      skills: { [SHARED_MEMBER.name]: declared },
    }).pipe(
      Effect.flatMap((graph) =>
        classifyTargetedUpdate({
          target: { type: "skill", name: SHARED_MEMBER.name, fqn: SHARED_MEMBER.fqn },
          graph,
          configuredPacks: [],
        }),
      ),
    );

  const bare = `${SHARED_MEMBER.fqn}@${SHARED_MEMBER_PIN.inside}`;

  it.effect("differs for a changed direct constraint on the same binding", () =>
    Effect.gen(function* () {
      const inside = yield* contextFor(bare);
      const changed = yield* contextFor(`${SHARED_MEMBER.fqn}@1.2.0`);

      expect(changed.fingerprint).not.toBe(inside.fingerprint);
    }),
  );
});
