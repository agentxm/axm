import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome, type OperationResult } from "@agentxm/workspace-kernel/operations";

import { workspaceWithAuthoredExtension } from "../../activation/test-helpers.js";
import { applyInstall, installRequest, previewInstall } from "../../../testing/install-world.js";

const bundledRequest = () =>
  installRequest({
    type: "skill",
    subject: { kind: "bundled" },
    planName: "Install bundled AXM skill",
  });

describe("Bundled official-skill recovery over an authored official skill", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("is blocked in preview and apply before any change", () => {
    const workspace = workspaceWithAuthoredExtension({
      type: "skill",
      name: "axm",
      enabled: true,
    });
    cleanups.push(workspace.cleanup);
    const authoredPath = nodePath.join(workspace.root, "skills", "axm", "src", "SKILL.md");
    // A stale acquired copy beside the authored skill never makes it replaceable.
    const stalePath = nodePath.join(
      workspace.root,
      "agent_extensions/agentxm/@agentxm/skills/axm/skill.json",
    );
    fs.mkdirSync(nodePath.dirname(stalePath), { recursive: true });
    fs.writeFileSync(
      stalePath,
      JSON.stringify({ owner: "@agentxm", type: "skill", name: "axm", version: "0.0.1" }),
    );
    const before = {
      settings: workspace.readFile("axm.json"),
      lock: workspace.readFile("axm.lock"),
      authored: fs.readFileSync(authoredPath, "utf8"),
      stale: fs.readFileSync(stalePath, "utf8"),
    };
    const expectBlocked = (resolution: OperationResult): void => {
      expect(deriveOperationOutcome(resolution)).toBe("blocked");
      expect(resolution.blocking).toMatchObject({
        class: "precondition-unmet",
        causeCode: "conflict",
        subject: "bundled-axm-skill-authored",
      });
      // The refusal names the authored skill as the cause a person must act on.
      expect(JSON.stringify(resolution)).toContain("workspace-authored");
      const counts = resolution.units.map((unit) => unit.state);
      expect(counts.filter((state) => state === "committed")).toEqual([]);
      expect(counts).toContain("blocked");
    };

    return workspace
      .provide(
        Effect.gen(function* () {
          expectBlocked(yield* previewInstall(bundledRequest()));
          expectBlocked(yield* applyInstall(bundledRequest()));

          expect(workspace.readFile("axm.json")).toBe(before.settings);
          expect(workspace.readFile("axm.lock")).toBe(before.lock);
          expect(fs.readFileSync(authoredPath, "utf8")).toBe(before.authored);
          expect(fs.readFileSync(stalePath, "utf8")).toBe(before.stale);
          expect(workspace.exists("agent_extensions/registry.agentxm.ai/@agentxm/skills/axm")).toBe(
            false,
          );
          expect(workspace.exists(".claude/skills/axm")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
