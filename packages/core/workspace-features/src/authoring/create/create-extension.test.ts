import * as fs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { createRequestFor } from "../test-support/create-requests.js";
import { CreateExtension } from "./create-extension.js";

describe("CreateExtension", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("refuses an invalid name as a typed failure without writing", () =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
      cleanups.push(created.cleanup);
      const before = created.snapshot();

      const failure = yield* CreateExtension.prepare(createRequestFor("skill", "re view")).pipe(
        Effect.provide(authoringWorkspaceLayer(created)),
        Effect.flip,
      );

      expect(failure).toMatchObject({ _tag: "ScaffoldNameInvalid", name: "re view" });
      expect(created.snapshot()).toEqual(before);
    }),
  );

  it.effect("refuses a skill whose agent directory is retargeted after preparation", () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
    cleanups.push(created.cleanup);
    created.writeSettings({ owner: "@acme", agents: ["claude-code"], instructionFiles: {} });
    fs.mkdirSync(nodePath.join(created.root, ".skills-a"), { recursive: true });
    created.write(".skills-b/review/SKILL.md", "Foreign skill.\n");
    fs.mkdirSync(nodePath.join(created.root, ".claude"), { recursive: true });
    const link = nodePath.join(created.root, ".claude/skills");
    fs.symlinkSync("../.skills-a", link);
    return Effect.gen(function* () {
      const candidate = yield* CreateExtension.prepare(createRequestFor("skill", "review"));
      fs.rmSync(link);
      fs.symlinkSync("../.skills-b", link);
      const before = created.snapshot();
      const resolution = yield* CreateExtension.previewOrApply(candidate, applyExecution);
      expect(deriveOperationOutcome(resolution)).toBe("blocked");
      expect(resolution.blocking).toMatchObject({ class: "stale-candidate" });
      expect(created.snapshot()).toEqual(before);
      expect(fs.readlinkSync(link)).toBe("../.skills-b");
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));
  });
});
