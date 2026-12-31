import * as fs from "node:fs";
import * as path from "node:path";

import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { DeprecationViewSchema } from "@agentxm/extension-model/unstable/extensions/deprecation";

import {
  deriveOperationOutcome,
  previewPlanExecution,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { readSettings } from "./install/test-helpers.js";
import {
  applyInstall,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../testing/install-world.js";
import { MigrateDeprecated } from "./index.js";

const SOURCE = "@acme/skills/old";
const NEXT_SKILL = "@acme/skills/new";
const NEXT_RULE = "@acme/rules/new";

const deprecate = (world: InstallWorld, value: Readonly<Record<string, unknown>>, name = "old") => {
  const index = path.join(world.registry.root, "extensions", "@acme", "skills", name, "index.json");
  const previous = fs.readFileSync(index, "utf8");
  expect(previous).toContain('"deprecation": null');
  const guidance = { deprecatedAt: "2026-03-01T00:00:00.000Z", ...value };
  fs.writeFileSync(
    index,
    previous.replace('"deprecation": null', `"deprecation": ${JSON.stringify(guidance)}`),
  );
  return {
    extensionRef: `@acme/skills/${name}`,
    deprecation: Schema.decodeUnknownSync(DeprecationViewSchema)(guidance),
  };
};

describe("Migrate deprecated extension", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const world = () => {
    const created = makeInstallWorld({ settings: { agents: ["claude-code", "codex"] } });
    cleanups.push(created.cleanup);
    created.registry.writeSkill("old", [{ version: "1.0.0", body: "Old guidance" }]);
    return created;
  };

  const installSource = (created: InstallWorld) =>
    created.workspace
      .provide(
        applyInstall(
          installRequest({
            type: "skill",
            subject: { kind: "source", source: SOURCE },
          }),
        ),
      )
      .pipe(Effect.provide(NodeServices.layer));

  it.effect.each([
    ["same-type", NEXT_SKILL],
    ["cross-type", NEXT_RULE],
  ] as const)(
    "replaces a superseded extension with a $0 successor in one plan",
    ([, replacement]) => {
      const created = world();
      if (replacement === NEXT_SKILL) {
        created.registry.writeSkill("new", [{ version: "1.0.0", body: "New guidance" }]);
      } else {
        created.registry.writeRule("new", [{ version: "1.0.0", body: "New rule" }]);
      }
      return created.workspace
        .provide(
          Effect.gen(function* () {
            yield* installSource(created);
            deprecate(created, {
              reason: "superseded",
              replacement: { status: "available", fqn: replacement },
            });
            const candidate = yield* MigrateDeprecated.prepare(SOURCE);
            const applied = yield* MigrateDeprecated.previewOrApply(
              candidate,
              preapprovedPlanExecution,
            );
            expect(deriveOperationOutcome(applied)).toBe("applied");
            const settings = readSettings(created.workspace);
            expect(JSON.stringify(settings)).not.toContain(SOURCE);
            expect(JSON.stringify(settings)).toContain(replacement);
            expect(settings["agents"]).toEqual(["claude-code", "codex"]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("preserves an installed successor and refuses to withdraw it in the same batch", () => {
    const created = world();
    created.registry.writeSkill("new", [{ version: "1.0.0", body: "Installed" }]);
    return created.workspace
      .provide(
        Effect.gen(function* () {
          yield* installSource(created);
          yield* applyInstall(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: NEXT_SKILL },
            }),
          );
          const notice = deprecate(created, {
            reason: "superseded",
            replacement: { status: "available", fqn: NEXT_SKILL },
          });
          const retired = deprecate(created, { reason: "obsolete", message: "Retired" }, "new");
          const rows = yield* MigrateDeprecated.review([notice, retired]);
          expect(rows[0]).toMatchObject({
            installedReplacement: true,
            recommended: "remove",
            actions: ["remove", "keep"],
          });
          const conflict = yield* Effect.flip(MigrateDeprecated.prepareBatch(rows, undefined));
          expect(conflict).toBeInstanceOf(OperationRefused);
          const batch = yield* MigrateDeprecated.prepareBatch(rows.slice(0, 1), undefined);
          expect(batch.summary).toContain("already installed");
          if (!batch.execution) throw new Error(batch.summary);
          const applied = yield* MigrateDeprecated.previewOrApply(
            { execution: batch.execution },
            preapprovedPlanExecution,
          );
          expect(deriveOperationOutcome(applied)).toBe("applied");
          const settings = JSON.stringify(readSettings(created.workspace));
          expect(settings).toContain(NEXT_SKILL);
          expect(settings).not.toContain(SOURCE);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("previews a batch and applies only the recommended changes together", () => {
    const created = world();
    for (const name of ["new", "retired", "manual", "also-old"]) {
      created.registry.writeSkill(name, [{ version: "1.0.0", body: name }]);
    }
    return created.workspace
      .provide(
        Effect.gen(function* () {
          for (const name of ["old", "retired", "manual", "also-old"]) {
            yield* applyInstall(
              installRequest({
                type: "skill",
                subject: { kind: "source", source: `@acme/skills/${name}` },
              }),
            );
          }
          const notices = [
            ...["old", "also-old"].map((name) =>
              deprecate(
                created,
                { reason: "superseded", replacement: { status: "available", fqn: NEXT_SKILL } },
                name,
              ),
            ),
            deprecate(created, { reason: "obsolete", message: "No longer needed." }, "retired"),
            deprecate(created, { reason: "unmaintained" }, "manual"),
          ];
          const before = created.workspace.snapshot();
          const rows = yield* MigrateDeprecated.review(notices);
          expect(rows.map((row) => row.recommended).sort()).toEqual([
            "keep",
            "remove",
            "replace",
            "replace",
          ]);
          const batch = yield* MigrateDeprecated.prepareBatch(rows, undefined);
          if (!batch.execution) throw new Error(batch.summary);
          const preview = yield* MigrateDeprecated.previewOrApply(
            { execution: batch.execution },
            previewPlanExecution,
          );
          expect(deriveOperationOutcome(preview)).toBe("previewed");
          expect(created.workspace.snapshot()).toEqual(before);
          const applied = yield* MigrateDeprecated.previewOrApply(
            { execution: batch.execution },
            preapprovedPlanExecution,
          );
          expect(deriveOperationOutcome(applied)).toBe("applied");
          const settings = JSON.stringify(readSettings(created.workspace));
          expect(settings).toContain(NEXT_SKILL);
          expect(settings).toContain("@acme/skills/manual");
          for (const name of ["old", "also-old", "retired"])
            expect(settings).not.toContain(`@acme/skills/${name}`);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("does not remove a source if the reviewed replacement changes", () => {
    const created = world();
    return created.workspace
      .provide(
        Effect.gen(function* () {
          yield* installSource(created);
          const notice = deprecate(created, {
            reason: "superseded",
            replacement: { status: "available", fqn: NEXT_SKILL },
          });
          const rows = yield* MigrateDeprecated.review([notice]);
          const index = path.join(
            created.registry.root,
            "extensions",
            "@acme",
            "skills",
            "old",
            "index.json",
          );
          fs.writeFileSync(index, fs.readFileSync(index, "utf8").replace(NEXT_SKILL, NEXT_RULE));
          const before = created.workspace.snapshot();
          const failure = yield* MigrateDeprecated.prepareBatch(rows, ["replace"]).pipe(
            Effect.flip,
          );
          expect(failure).toMatchObject({
            category: "conflict",
            detail: expect.stringContaining("guidance changed"),
          });
          expect(created.workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("removes an obsolete extension", () => {
    const created = world();
    return created.workspace
      .provide(
        Effect.gen(function* () {
          yield* installSource(created);
          deprecate(created, { reason: "obsolete", message: "No longer needed." });
          const candidate = yield* MigrateDeprecated.prepare(SOURCE);
          const applied = yield* MigrateDeprecated.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );
          expect(deriveOperationOutcome(applied)).toBe("applied");
          expect(JSON.stringify(readSettings(created.workspace))).not.toContain(SOURCE);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect.each([
    // Unmaintained and other share the manual-choice refusal.
    ["unmaintained", { reason: "unmaintained" }],
    ["concealed", { reason: "superseded", replacement: { status: "unavailable" } }],
  ] as const)("refuses $0 without changing the workspace", ([, deprecation]) => {
    const created = world();
    return created.workspace
      .provide(
        Effect.gen(function* () {
          yield* installSource(created);
          const notice = deprecate(created, deprecation);
          const rows = yield* MigrateDeprecated.review([notice]);
          expect(rows).toMatchObject([{ actions: ["remove", "keep"], recommended: "keep" }]);
          const before = created.workspace.snapshot();
          const failure = yield* MigrateDeprecated.prepare(SOURCE).pipe(Effect.flip);
          expect(String(failure)).toBeTruthy();
          expect(created.workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "refuses a Pack-owned member and directs the publisher to update the dependency",
    () => {
      const created = world();
      created.registry.writePack("bundle", [
        {
          version: "1.0.0",
          dependencies: { [SOURCE]: "^1.0.0" },
        },
      ]);
      return created.workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstall(
              installRequest({
                type: "pack",
                subject: { kind: "source", source: "@acme/packs/bundle" },
              }),
            );
            const notice = deprecate(created, {
              reason: "obsolete",
              message: "Remove from the Pack.",
            });
            const rows = yield* MigrateDeprecated.review([notice]);
            expect(rows).toMatchObject([
              { actions: ["keep"], restriction: expect.stringContaining("@acme/packs/bundle") },
            ]);
            expect(
              (yield* MigrateDeprecated.prepareBatch(rows, undefined)).execution,
            ).toBeUndefined();
            const before = created.workspace.snapshot();
            const failure = yield* MigrateDeprecated.prepare(SOURCE).pipe(Effect.flip);
            expect(failure).toBeInstanceOf(OperationRefused);
            if (failure instanceof OperationRefused) {
              expect(failure.detail).toContain("pack publisher");
            }
            expect(created.workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
