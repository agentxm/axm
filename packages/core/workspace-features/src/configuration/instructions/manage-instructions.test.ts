/**
 * Instruction management refuses a plan whose settings changed after
 * planning, fails on an unreadable settings or lockfile document instead of
 * planning over it, and removes the alias ignore region it observed when a
 * disable finds no alias left to remove.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import { makeConfigurationFixture } from "../testing.js";
import { ManageInstructions } from "./manage-instructions.js";
import { applyInstructionsRequest } from "./test-helpers.js";

const enable = (fileName: string) =>
  ({ action: "enable", fileName, gitignoreAliases: false }) as const;

describe("Instruction management guards its workspace documents", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const fixture = () => {
    const world = makeConfigurationFixture({
      settings: { agents: ["claude-code"] },
      files: { "AGENTS.md": "# Authored instructions\n" },
    });
    cleanups.push(world.cleanup);
    return world;
  };

  it.effect(
    "refuses a plan whose settings changed after planning without writing",
    () => {
      const world = fixture();
      return world
        .provide(
          Effect.gen(function* () {
            const candidate = yield* ManageInstructions.prepare(enable("AGENTS.md"));
            if (candidate._tag === "Unchanged") throw new Error("Expected a planned enable");
            world.writeFile(
              "axm.json",
              `${JSON.stringify({ agents: ["claude-code", "cursor"] }, null, 2)}\n`,
            );
            const before = world.snapshot();
            const resolution = yield* ManageInstructions.previewOrApply(
              candidate,
              preapprovedPlanExecution,
            );
            expect(deriveOperationOutcome(resolution)).toBe("blocked");
            expect(resolution.blocking).toMatchObject({ class: "stale-candidate" });
            expect(world.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
    { timeout: 30_000 },
  );

  it.effect(
    "fails to plan over an unreadable lockfile or settings document",
    () => {
      const world = fixture();
      return world
        .provide(
          Effect.gen(function* () {
            yield* applyInstructionsRequest(enable("AGENTS.md"));
            world.writeFile("axm.lock", "this is = not [ a lockfile\n");
            const lockfile = yield* Effect.flip(ManageInstructions.prepare(enable("TEAM.md")));
            world.writeFile("axm.json", "{ not json\n");
            const settings = yield* Effect.flip(ManageInstructions.prepare(enable("TEAM.md")));
            expect(lockfile).toMatchObject({ _tag: "LockfileParseError" });
            expect(settings).toMatchObject({ _tag: "SettingsParseError" });
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
    { timeout: 30_000 },
  );

  // The spec's disable removes the alias first; here the alias is already
  // gone, so the region removal works from the observation's own admission.
  it.effect(
    "removes the observed alias region when no alias is left to remove",
    () => {
      const world = makeConfigurationFixture({
        settings: { agents: ["claude-code"] },
        files: { "AGENTS.md": "# Authored instructions\n", ".gitignore": "dist/\n" },
      });
      cleanups.push(world.cleanup);
      fs.mkdirSync(nodePath.join(world.root, ".git"));
      const alias = nodePath.join(world.root, "CLAUDE.md");
      return world
        .provide(
          Effect.gen(function* () {
            yield* applyInstructionsRequest({
              action: "enable",
              fileName: "AGENTS.md",
              gitignoreAliases: true,
            });
            expect(world.readFile(".gitignore")).toContain("axm:instruction-aliases");
            fs.rmSync(alias);
            const outcome = yield* applyInstructionsRequest({ action: "disable" });
            expect(outcome).toMatchObject({ outcome: "applied" });
            expect(world.readFile(".gitignore")).toBe("dist/\n");
            expect(fs.existsSync(alias)).toBe(false);
            expect(JSON.parse(world.readFile("axm.json"))).toMatchObject({
              instructionFiles: false,
            });
            expect(world.readFile("axm.lock")).not.toContain(".gitignore");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
    { timeout: 30_000 },
  );
});
