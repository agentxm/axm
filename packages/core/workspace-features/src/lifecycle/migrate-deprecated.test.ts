/**
 * A migration settles its replacement install as a child plan, so the
 * replacement's own blockers must reach the migration's plan.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import {
  applyInstall,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../testing/install-world.js";
import { MigrateDeprecated } from "./migrate-deprecated.js";

const SOURCE = "@acme/skills/old";
const REPLACEMENT = "@acme/skills/new";

const supersede = (world: InstallWorld): void => {
  const index = path.join(
    world.registry.root,
    "extensions",
    "@acme",
    "skills",
    "old",
    "index.json",
  );
  const previous = fs.readFileSync(index, "utf8");
  expect(previous).toContain('"deprecation": null');
  fs.writeFileSync(
    index,
    previous.replace(
      '"deprecation": null',
      `"deprecation": ${JSON.stringify({
        deprecatedAt: "2026-03-01T00:00:00.000Z",
        reason: "superseded",
        message: "Retired guidance",
        replacement: { status: "available", fqn: REPLACEMENT },
      })}`,
    ),
  );
};

describe("migration child plans", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("a migration whose replacement cannot be placed carries each placement blocker", () => {
    const world = makeInstallWorld({ settings: { agents: ["claude-code", "codex"] } });
    cleanups.push(world.cleanup);
    world.registry.writeSkill("old", [{ version: "1.0.0", body: "Old guidance" }]);
    world.registry.writeSkill("new", [{ version: "1.0.0", body: "New guidance" }]);
    // A leftover staging directory beside the replacement's retained address
    // fails the replacement's placement preflight.
    const staging = path.join(
      world.workspace.root,
      `${fileRegistryPackagePath(world.registry, "skills", "new")}.axm-staging`,
    );
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(
            installRequest({ type: "skill", subject: { kind: "source", source: SOURCE } }),
          );
          supersede(world);
          fs.mkdirSync(staging, { recursive: true });
          fs.writeFileSync(path.join(staging, "SKILL.md"), "partial\n");
          const candidate = yield* MigrateDeprecated.prepare(SOURCE);
          // The replacement's own blocker, then the migration's own.
          expect(
            (candidate.execution.plan.riskConditions ?? []).filter(
              (risk) => risk.id === "retained-package-placement" && risk.level === "blocked",
            ),
          ).toHaveLength(2);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
