import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { observeSettingsPublications } from "../test-support/settings-publications.js";
import { CreateExtension, ImportNativeExtension } from "../index.js";
import { applyExecution, makeAuthoringWorkspace } from "../test-support/authoring-workspace.js";

it.effect.each(["create", "import"] as const)(
  "publishes one inactive declaration under the lock during %s",
  (mode) =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() => makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] })),
        (fixture) => Effect.sync(fixture.cleanup),
      );
      world.write("native/src/check.sh", "#!/bin/sh\nexit 0\n");
      world.write(
        "native/hooks.json",
        JSON.stringify({
          hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "bash src/check.sh" }] }] },
        }),
      );
      const { publications, lockedReads, scratchPrefixes, layer } =
        observeSettingsPublications(world);
      const result = yield* Effect.gen(function* () {
        if (mode === "create") {
          const candidate = yield* CreateExtension.prepare({
            type: "hook",
            name: "audit",
            owner: Option.none(),
            runtime: "bash",
            protocol: "claude-code",
            event: "PreToolUse",
            matcher: Option.none(),
          });
          return yield* CreateExtension.previewOrApply(candidate, applyExecution);
        }
        const candidate = yield* ImportNativeExtension.prepare({
          type: "hook",
          source: path.join(world.root, "native"),
          target: "@acme/hooks/audit",
          protocol: "claude-code",
          enable: false,
        });
        return yield* ImportNativeExtension.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(layer));
      expect(
        result.units.map((unit) => unit.state),
        JSON.stringify(result),
      ).toEqual(["committed"]);
      expect(scratchPrefixes).not.toContain("axm-create-preview-");
      expect(publications).toEqual([
        {
          locked: true,
          state: expect.objectContaining({
            hooks: { audit: { source: "workspace", enabled: false } },
          }),
        },
      ]);
      expect(lockedReads.length).toBeGreaterThan(0);
      expect(lockedReads.map((text) => JSON.parse(text).hooks?.audit).filter(Boolean)).toEqual(
        expect.arrayContaining([{ source: "workspace", enabled: false }]),
      );
      for (const text of lockedReads) {
        const hook: unknown = JSON.parse(text).hooks?.audit;
        if (hook !== undefined) expect(hook).toEqual({ source: "workspace", enabled: false });
      }
      expect(world.exists("hooks/audit/hook.json")).toBe(true);
      expect(world.exists(".claude/settings.json")).toBe(false);
    }).pipe(Effect.scoped),
);
