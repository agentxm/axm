import { Unknown } from "../../../domain/index.js";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";

import { defineSpecification } from "@agentxm/specification-metadata";

import { ownsLauncher } from "../preparation/ownership.js";
import { makeUpgradeTrial } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/upgrade/ownership-precedes-release-selection",
  title: "Upgrade establishes ownership before release selection",
  statement:
    "Upgrade shall identify the installation owner before performing canonical release selection so unresolved ownership fails without an unnecessary release-authority request and every later availability and mutation decision is installer-specific, leaving project pins and temporary installs untouched.",
  class: "constraint",
  role: "supporting",
  goals: ["trustworthy-distribution", "actionable-diagnostics"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Ownership is resolved before release selection", () => {
  it("requires a top-level global launcher even when a project shares pnpm's store", () => {
    const entry = "node_modules/axm.sh/dist/src/npm-launcher.js";
    const realPath = `/shared/store/links/axm.sh/${entry}`;
    const global = "/pnpm/global/v11";
    expect(
      ownsLauncher("pnpm", global, {
        path: `${global}/deb8-18f13a1cf3d28d00-0/${entry}`,
        realPath,
      }),
    ).toBe(true);
    for (const directory of [
      "/project",
      "/cache/_npx/task",
      "/pnpm/global/v11-local",
      "/pnpm/global/v11/a/node_modules/b",
    ]) {
      const path = `${directory}/${entry}`;
      expect(ownsLauncher("pnpm", global, { path, realPath })).toBe(false);
      expect(ownsLauncher("npm", "/opt/lib/node_modules", { path, realPath: path })).toBe(false);
      expect(ownsLauncher("yarn", "/opt/yarn/global", { path, realPath: path })).toBe(false);
    }
    const yarn = `/opt/yarn/global/${entry}`;
    expect(ownsLauncher("yarn", "/opt/yarn/global", { path: yarn, realPath: yarn })).toBe(true);
  });

  it("accepts two names for the verified npm root but refuses a project link into it", () => {
    const root = "C:/Users/RUNNER~1/global/node_modules";
    const canonical = "C:/Users/runneradmin/global/node_modules";
    const entry = "axm.sh/dist/src/npm-launcher.js";
    const realPath = `${canonical}/${entry}`;
    expect(ownsLauncher("npm", root, { path: `${root}/${entry}`, realPath }, canonical)).toBe(true);
    expect(
      ownsLauncher("npm", root, { path: `C:/project/node_modules/${entry}`, realPath }, canonical),
    ).toBe(false);
  });

  it.effect("refuses unresolved ownership before latest release selection", () =>
    Effect.gen(function* () {
      const upgrade = yield* makeUpgradeTrial({ method: new Unknown({ reason: "ambiguous" }) });
      const failure = yield* Effect.flip(upgrade.run());
      expect(failure._tag).toBe("UpgradeFailed");
      expect(failure.category).toBe("validation");
      expect(failure.detail).toContain("Could not determine how AXM was installed");
      expect(upgrade.releaseRequests).toEqual([]);
      expect(upgrade.calls).toEqual([]);
      expect(upgrade.installMetaWrites).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
