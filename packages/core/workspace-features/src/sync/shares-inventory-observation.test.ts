import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { SyncWorkspace } from "./sync-workspace.js";
import { applySync, makeSyncFixture, syncRequest } from "../testing/sync-fixture.js";
import { writeLocalSkillPackage } from "../testing/local-packages.js";

describe("Sync inventory observation", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "refuses a native config alias introduced between preview and the acquired sync",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
        files: { ".claude/settings.json": "{}\n", ".agents/keep": "keep\n" },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });
      const alias = path.join(workspace.root, ".agents", "hooks.json");
      const holder = path.join(
        workspace.root,
        ".axm",
        "tmp",
        "workspace-transition.lock",
        "holder.json",
      );
      const statuses: { held: boolean; status: string }[] = [];
      const fileSystem = Layer.effect(
        FileSystem.FileSystem,
        Effect.map(FileSystem.FileSystem, (base) =>
          FileSystem.make({
            ...base,
            lstat: (target) =>
              target !== alias
                ? base.lstat(target)
                : base.lstat(target).pipe(
                    Effect.tap((info) =>
                      Effect.sync(() => {
                        statuses.push({ held: fs.existsSync(holder), status: info.type });
                      }),
                    ),
                    Effect.tapError((error) =>
                      Effect.sync(() => {
                        statuses.push({ held: fs.existsSync(holder), status: error.reason._tag });
                      }),
                    ),
                  ),
          }),
        ),
      ).pipe(Layer.provide(NodeServices.layer));
      return workspace
        .provide(
          Effect.gen(function* () {
            const plan = yield* SyncWorkspace.prepare(syncRequest());
            if (plan._tag === "AlreadyReconciled")
              throw new Error("Expected the missing Skill to require repair");
            yield* SyncWorkspace.previewOrApply(plan, previewPlanExecution);
            expect(statuses).toContainEqual({ held: false, status: "NotFound" });
            fs.symlinkSync("../.claude/settings.json", alias);
            statuses.length = 0;
            const before = workspace.snapshot();
            const result = yield* SyncWorkspace.previewOrApply(plan, preapprovedPlanExecution);
            expect(statuses).toContainEqual({ held: true, status: "SymbolicLink" });
            expect(result.blocking?.class).toBe("stale-candidate");
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(Layer.merge(NodeServices.layer, fileSystem)));
    },
  );

  it.effect("rechecks observed inventory before applying a prepared sync", () => {
    const names = ["review", "triage"];
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        skills: Object.fromEntries(names.map((name) => [name, `./vendor/${name}`])),
      },
    });
    cleanups.push(workspace.cleanup);
    for (const name of names) writeLocalSkillPackage(workspace.root, { name });

    const directory = path.join(workspace.root, ".claude", "skills");
    const holder = path.join(
      workspace.root,
      ".axm",
      "tmp",
      "workspace-transition.lock",
      "holder.json",
    );
    const sibling = path.join(directory, "triage");
    const linkReads: { readonly held: boolean; readonly spelling: string }[] = [];
    const visits: { readonly held: boolean; readonly names: ReadonlyArray<string> }[] = [];
    const fileSystem = Layer.effect(
      FileSystem.FileSystem,
      Effect.map(FileSystem.FileSystem, (base) =>
        FileSystem.make({
          ...base,
          readLink: (target) =>
            base.readLink(target).pipe(
              Effect.tap((spelling) =>
                Effect.sync(() => {
                  if (target === sibling) linkReads.push({ held: fs.existsSync(holder), spelling });
                }),
              ),
            ),
          readDirectory: (target, options) =>
            base.readDirectory(target, options).pipe(
              Effect.tap((entries) =>
                Effect.sync(() => {
                  if (target === directory)
                    visits.push({ held: fs.existsSync(holder), names: [...entries].sort() });
                }),
              ),
            ),
        }),
      ),
    ).pipe(Layer.provide(NodeServices.layer));
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          workspace.remove(".claude/skills/review");
          visits.length = 0;
          linkReads.length = 0;
          const original = fs.readlinkSync(sibling);
          const candidate = yield* SyncWorkspace.prepare(syncRequest());
          if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a repair plan");
          yield* SyncWorkspace.previewOrApply(candidate, previewPlanExecution);
          expect(visits).toContainEqual({ held: false, names: ["triage"] });
          expect(linkReads).toContainEqual({ held: false, spelling: original });
          visits.length = 0;
          workspace.remove(".claude/skills/triage");
          const before = workspace.snapshot();
          const result = yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
          expect(deriveOperationOutcome(result)).toBe("blocked");
          expect(result.blocking?.class).toBe("stale-candidate");
          expect(visits).toContainEqual({ held: true, names: [] });
          expect(workspace.snapshot()).toEqual(before);

          // Restore the name while selecting a different real package.
          const other = path.join(workspace.root, "vendor", "review", "src");
          fs.symlinkSync(other, sibling);
          visits.length = 0;
          linkReads.length = 0;
          const redirected = workspace.snapshot();
          const retry = yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
          expect(retry.blocking?.class).toBe("stale-candidate");
          expect(visits).toContainEqual({ held: true, names: ["triage"] });
          expect(linkReads).toContainEqual({ held: true, spelling: other });
          expect(workspace.snapshot()).toEqual(redirected);
        }),
      )
      .pipe(Effect.provide(Layer.merge(NodeServices.layer, fileSystem)));
  });
});
