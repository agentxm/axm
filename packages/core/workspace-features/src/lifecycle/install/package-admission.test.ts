import * as path from "node:path";
import { npmPackageHost } from "../../testing/test-helpers.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PlatformError from "effect/PlatformError";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { interactiveOnlyPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { applyInstall, installRequest, previewInstall } from "../../testing/install-world.js";
import { makeLifecycleFixture, type LifecycleFixtureOptions } from "../testing.js";
import { InstallExtensions, UpdateExtensions } from "../index.js";
import {
  applyUpdate,
  configuredUpdateRequest,
  expectResolved,
  previewUpdate,
} from "../update/test-helpers.js";
import { applyUninstall, uninstallRequest } from "../uninstall/test-helpers.js";

const original = "# Review\n";
const next = original + "Updated.\n";
const skill = "node_modules/widgets/skills/review/SKILL.md";
const native = ".claude/skills/review/SKILL.md";
const source = "package:npm/widgets//skills/review";
const request = installRequest({ type: "skill", subject: { kind: "source", source } });
const update = configuredUpdateRequest({ type: "skill", nameFilters: ["review"] });
const remove = uninstallRequest({ type: "skill", selector: "review" });
const fixture = (confirmation?: LifecycleFixtureOptions["confirmation"]) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      makeLifecycleFixture({
        ...(confirmation === undefined ? {} : { confirmation }),
        settings: { agents: ["claude-code"] },
        sources: "live",
        installedExecutables: ["claude"],
        files: {
          "package.json": JSON.stringify({
            dependencies: { widgets: "npm:widget-kit@^3", other: "1.0.0" },
          }),
          "node_modules/widgets/package.json": JSON.stringify({
            name: "widget-kit",
            version: "3.2.0",
          }),
          "node_modules/other/package.json": JSON.stringify({ name: "other", version: "1.0.0" }),
          "node_modules/other/skills/review/SKILL.md": "Replacement",
          [skill]: original,
        },
      }),
    ),
    (workspace) => Effect.sync(workspace.cleanup),
  );

describe("Package source adoption", () => {
  it.effect(
    "preserves an existing foreign directory link and its referent through preview and apply",
    () =>
      Effect.gen(function* () {
        const workspace = yield* fixture();
        const fs = yield* FileSystem.FileSystem;
        const target = path.join(workspace.root, ".claude/skills/review");
        workspace.writeFile("foreign/SKILL.md", "Unmanaged");
        yield* fs.makeDirectory(path.dirname(target), { recursive: true });
        yield* fs.symlink(path.join(workspace.root, "foreign"), target);
        const before = workspace.snapshot();
        for (const action of [previewInstall, applyInstall]) {
          const result = yield* workspace.provide(action(request));
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("blocked");
          expect(JSON.stringify(result)).toContain("Preserved unowned skill artifact");
          expect(workspace.snapshot()).toEqual(before);
        }
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
  );
  it.effect.each(["EIO", "ENOSYS"])(
    "settles an agent link failure (%s) without losing package files",
    (code) =>
      Effect.gen(function* () {
        const workspace = yield* fixture();
        const fs = yield* FileSystem.FileSystem;
        const before = workspace.snapshot();
        const refused: string[] = [];
        const rejecting = {
          ...fs,
          symlink: (from: string, to: string) => {
            if (
              [".claude/skills/review", ".agents/skills/review"].some(
                (entry) => path.join(workspace.root, entry) === to,
              )
            ) {
              refused.push(to);
              return Effect.fail(
                PlatformError.systemError({
                  _tag: "Unknown",
                  module: "FileSystem",
                  method: "symlink",
                  cause: { code },
                }),
              );
            }
            return fs.symlink(from, to);
          },
        } satisfies FileSystem.FileSystem;
        const result = yield* workspace
          .provide(applyInstall(request))
          .pipe(Effect.provideService(FileSystem.FileSystem, rejecting));
        expect(refused.length).toBeGreaterThan(0);
        if (code === "EIO") {
          expect(result.units[0]).toMatchObject({ state: "failed", disposition: "restored" });
          expect(workspace.snapshot()).toEqual(before);
        } else {
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
          expect((yield* fs.lstat(path.join(workspace.root, path.dirname(native)))).type).toBe(
            "Directory",
          );
          expect(workspace.readFile(native)).toBe(original);
          const removed = yield* workspace.provide(applyUninstall(remove));
          expect(deriveOperationOutcome(removed), JSON.stringify(removed)).toBe("applied");
          expect(workspace.exists(native)).toBe(false);
          expect(workspace.readFile(skill)).toBe(original);
        }
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
    30000,
  );

  it.effect(
    "requires a specific review when the same release starts supplying different bytes",
    () =>
      Effect.gen(function* () {
        const workspace = yield* fixture();
        yield* workspace.provide(applyInstall(request));
        workspace.writeFile(skill, next);
        const before = workspace.snapshot();
        const preview = expectResolved(yield* workspace.provide(previewUpdate(update)));
        expect(preview.riskConditions).toContainEqual(
          expect.objectContaining({ id: "package-content-changed", consent: "interactive-only" }),
        );
        const result = expectResolved(yield* workspace.provide(applyUpdate(update)));
        expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("blocked");
        expect(workspace.snapshot()).toEqual(before);
        expect(workspace.readFile(native)).toBe(original);
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
  );

  it.effect.each([false, true])(
    "reopens the dependency after confirmation before accepting staged bytes (drift %s)",
    (drift) =>
      Effect.gen(function* () {
        const interaction: { onConfirm?: () => void } = {};
        const workspace = yield* fixture({
          available: true,
          answer: "approved",
          onConfirm: () => interaction.onConfirm?.(),
        });
        yield* workspace.provide(applyInstall(request));
        workspace.writeFile(skill, next);
        let before = workspace.snapshot();
        let confirmed = false;
        interaction.onConfirm = () => {
          confirmed = true;
          expect(workspace.snapshot()).toEqual(before);
          if (drift) workspace.writeFile(skill, "Changed after acquisition");
          before = workspace.snapshot();
        };
        const result = yield* workspace.provide(
          Effect.gen(function* () {
            const candidate = yield* UpdateExtensions.prepare(update);
            if (candidate.outcome === "nothing-configured")
              throw new Error("Missing accepted Skill");
            return (yield* UpdateExtensions.previewOrApply(
              candidate,
              interactiveOnlyPlanExecution({ command: ["update"], arguments: [] }),
            )).operationResult;
          }),
        );
        expect(confirmed).toBe(true);
        if (drift) {
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("blocked");
          expect(workspace.snapshot()).toEqual(before);
          expect(workspace.readFile(native)).toBe(original);
        } else {
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
          expect(workspace.readFile(native)).toBe(next);
        }
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
    30000,
  );

  it.effect(
    "only replaces one package with another through explicit source review",
    () =>
      Effect.gen(function* () {
        const workspace = yield* fixture({ available: true, answer: "approved" });
        yield* workspace.provide(applyInstall(request));
        const before = workspace.snapshot();
        const replacement = installRequest({
          type: "skill",
          subject: { kind: "source", source: "package:npm/other//skills/review" },
        });
        const preview = yield* workspace.provide(previewInstall(replacement));
        expect(preview.riskConditions).toContainEqual(
          expect.objectContaining({ id: "source-authority-change", consent: "interactive-only" }),
        );
        expect(workspace.snapshot()).toEqual(before);
        const result = yield* workspace.provide(
          Effect.gen(function* () {
            const candidate = yield* InstallExtensions.prepare(replacement);
            return (yield* InstallExtensions.previewOrApply(
              candidate,
              interactiveOnlyPlanExecution({ command: ["install"], arguments: [] }),
            )).operationResult;
          }),
        );
        expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
        expect(workspace.readFile(native)).toBe("Replacement");
        expect(workspace.readFile("axm.lock")).toContain("pkg:npm/other@1.0.0");
        expect(workspace.readFile("axm.lock")).not.toContain("pkg:npm/widget-kit");
        expect(workspace.readFile(skill)).toBe(original);
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
    30000,
  );
});
