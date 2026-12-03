/**
 * The Pack-uninstall graph gate.
 *
 * Classifying one unsettled desired-state graph is a decision over data, so
 * these examples hand `planPackUninstallGraphReadiness` the exact problem set
 * the evaluation emits and read the decision back. The end-to-end consequences
 * of that decision — what is removed, what is preserved, what stays blocked —
 * belong to `cli/uninstall/retires-a-desired-pack-whose-package-is-unreadable`.
 */

import { describe, expect, it } from "@effect/vitest";

import type { DesiredStateGraph } from "@agentxm/workspace-kernel/workspace-state";

import { PACK_UNINSTALL_GRAPH_BLOCKER_ID, planPackUninstallGraphReadiness } from "./readiness.js";

const unsettledGraph = (problems: DesiredStateGraph["problems"]): DesiredStateGraph => ({
  nodes: [],
  mcpSourceClosures: [],
  problems,
  packMembership: [],
});

const manifestPath = "packs/toolkit/pack.json";

describe("pack uninstall graph readiness", () => {
  it("stays blocked when an I/O failure hid the target's manifest", () => {
    const decision = planPackUninstallGraphReadiness(
      unsettledGraph([
        {
          type: "pack-manifest-unavailable",
          pack: "@acme/packs/toolkit",
          path: manifestPath,
          reason: "unreadable",
          cause: "PermissionDenied",
        },
      ]),
      ["@acme/packs/toolkit"],
      "project",
    );

    expect(decision).toMatchObject({ readiness: "blocked", id: PACK_UNINSTALL_GRAPH_BLOCKER_ID });
  });
});
