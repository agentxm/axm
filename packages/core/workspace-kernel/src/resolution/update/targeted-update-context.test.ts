import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";

import {
  ManagedOutputRowsTest,
  SHARED_MEMBER,
  SHARED_MEMBER_PIN,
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

layer(ManagedOutputRowsTest())("classifyTargetedUpdate", (it) => {
  it.effect("blocks a pack member whose source authority is workspace-authored", () =>
    Effect.gen(function* () {
      const context = yield* classifyTargetedUpdate({
        target,
        graph: {
          ...graph([
            node([
              {
                type: "pack",
                pack: { authority: "workspace", fqn: "@acme/packs/toolkit" },
                source: "workspace",
                sourceAuthority: { authority: "workspace", fqn: "@acme/packs/toolkit" },
                constraint: "^1.0.0",
                enabled: true,
              },
            ]),
          ]),
          packMembership: [
            {
              settingsName: "toolkit",
              pack: "@acme/packs/toolkit",
              enabled: true,
              routes: "active",
              declared: { status: "known", members: [target] },
            },
          ],
        },
      });

      expect(context.public).toMatchObject({
        authority: "blocked",
        blocker: "source-authority",
        packs: [{ configuredName: "toolkit", source: "workspace" }],
      });
    }),
  );

  it.effect("keeps a qualified Pack declaration and excludes a disabled owner", () =>
    Effect.gen(function* () {
      const packs = {
        alpha: { source: "agentxm:@acme/packs/alpha", enabled: true },
        beta: { source: "@acme/packs/beta", enabled: false },
      };
      const graph = yield* sharedMemberGraph(SHARED_MEMBER_PIN.inside, { packs });
      const context = yield* classifyTargetedUpdate({ target, graph });
      expect(context.public.packs).toMatchObject([
        { fqn: "@acme/packs/alpha", configuredName: "alpha", source: "registry" },
      ]);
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
      });

      expect(context.public.blocker).toBe("incomplete-graph");
    }),
  );
});

layer(ManagedOutputRowsTest())("targeted update fingerprints", (it) => {
  const contextFor = (pin: string, explicitRange?: string) =>
    sharedMemberGraph(pin).pipe(
      Effect.flatMap((graph) =>
        classifyTargetedUpdate({
          target: { type: "skill", name: SHARED_MEMBER.name, fqn: SHARED_MEMBER.fqn },
          graph,
          ...(explicitRange === undefined ? {} : { explicitRange }),
        }),
      ),
    );

  it.effect("differs for a changed direct constraint on the same binding", () =>
    Effect.gen(function* () {
      const inside = yield* contextFor(SHARED_MEMBER_PIN.inside);
      const changed = yield* contextFor("1.2.0");

      expect(changed.fingerprint).not.toBe(inside.fingerprint);
      expect(inside.expectedFinalFingerprint).toBe(inside.fingerprint);
    }),
  );

  it.effect("allows exactly the requested direct pin with both Pack owners intact", () =>
    Effect.gen(function* () {
      const requested = yield* contextFor(SHARED_MEMBER_PIN.inside, "1.2.0");
      const applied = yield* contextFor("1.2.0", "1.2.0");
      expect(requested.public.blocker).toBeUndefined();
      expect(requested.public.packs).toHaveLength(2);
      expect(requested.expectedFinalFingerprint).not.toBe(requested.fingerprint);
      expect(requested.expectedFinalFingerprint).toBe(applied.fingerprint);
    }),
  );
});
