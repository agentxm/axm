/**
 * The two staleness gates a settled pack removal passes before it applies.
 *
 * A candidate is built from one reading of the desired state and applied
 * against another; both gates compare the two readings, so they are decisions
 * over data and are exercised as such. What a passing gate then removes is
 * `cli/uninstall/retires-a-desired-pack-whose-package-is-unreadable`'s
 * business.
 */

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import {
  desiredExtensionKey,
  UNCONSTRAINED_DESIRED_NODE,
  type DesiredExtensionNode,
  type DesiredNodeIdentity,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  validatePackRetirementFacts,
  validateResolvedPackUninstallTargets,
  type ResolvedPackUninstallTarget,
} from "./plan.js";

const bound = (sourceName: string, endpoint: string): DesiredNodeIdentity => ({
  authority: "registry",
  fqn: "@acme/packs/toolkit",
  registry: { sourceName, endpoint: decodeRegistryEndpointSync(endpoint) },
});

const packNode = (identity: DesiredNodeIdentity): DesiredExtensionNode => ({
  type: "pack",
  name: "toolkit",
  identity,
  source: desiredExtensionKey(identity),
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source: desiredExtensionKey(identity), enabled: true }],
});

describe("pack uninstall target precondition", () => {
  it.effect("fails with conflict when a Registry Pack's alias now names another endpoint", () =>
    Effect.gen(function* () {
      const planned: ResolvedPackUninstallTarget = {
        type: "pack",
        owner: decodeHandleSync("@acme"),
        name: decodeExtensionNameSync("toolkit"),
        authority: "registry",
        desiredIdentity: bound("primary", "https://registry.example"),
      };
      const error = yield* validateResolvedPackUninstallTargets(
        {
          packMembership: [],
          nodes: [packNode(bound("primary", "https://mirror.example"))],
          mcpSourceClosures: [],
          problems: [],
        },
        [planned],
      ).pipe(Effect.flip);
      expect(error.category).toBe("conflict");
    }),
  );
});

describe("pack retirement staleness", () => {
  const retirement = {
    pack: "@acme/packs/toolkit",
    manifestPath: "packs/toolkit/pack.json",
    reason: "missing",
  } as const;

  it.effect("conflicts when the target's package became unreadable before apply", () =>
    Effect.gen(function* () {
      const error = yield* validatePackRetirementFacts({
        planned: [],
        observed: [retirement],
      }).pipe(Effect.flip);
      expect(error.category).toBe("conflict");
    }),
  );
});
