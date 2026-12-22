import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome, OperationRefused } from "@agentxm/workspace-kernel/operations";

import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
} from "../../testing/install-world.js";
import { makeLifecycleFixture, type LifecycleFixture } from "../testing.js";
import {
  writeLocalHookPackage,
  writeLocalKnowledgePackage,
  writeLocalRulePackage,
  writeLocalSkillPackage,
  writeLocalSubagentPackage,
} from "../../testing/local-packages.js";
import { makeFileRegistry, type FileRegistry } from "@agentxm/registry-client/testing";
import { previewUninstall, uninstallRequest } from "./test-helpers.js";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";

/**
 * One row per extension type a removal can withdraw. Each row installs the
 * extension for real first, because a preview of a removal is only meaningful
 * against something the workspace actually holds.
 */
interface UninstallRow {
  readonly label: string;
  readonly type: InstallableExtensionType;
  /** Publishes the extension and returns the source an install would name. */
  readonly source: (args: {
    readonly workspace: LifecycleFixture;
    readonly registry: FileRegistry;
  }) => string;
  /** The selector the removal names. */
  readonly selector: string;
  /** A workspace-relative path the install realized and the preview must leave. */
  readonly retained: ReadonlyArray<string>;
  /**
   * A selector of this type the workspace does not desire, and what previewing
   * its removal reports. The report differs by type today — six settle as a
   * no-op with no unit at all, while an MCP connection settles a ready unit that
   * withdraws nothing — so each row carries its own expectation rather than
   * one shared sentence hiding the difference.
   */
  readonly absent: {
    readonly selector: string;
    readonly reports: "nothing-at-all" | "a-unit-that-withdraws-nothing";
  };
}

const NAME = "demo";

const rows: ReadonlyArray<UninstallRow> = [
  {
    label: "skill",
    type: "skill",
    source: ({ workspace }) => writeLocalSkillPackage(workspace.root, { name: NAME }),
    selector: NAME,
    retained: [`.claude/skills/${NAME}`],
    absent: { selector: "release-*", reports: "nothing-at-all" },
  },
  {
    label: "subagent",
    type: "subagent",
    source: ({ workspace }) => writeLocalSubagentPackage(workspace.root, { name: NAME }),
    selector: NAME,
    retained: [`.claude/agents/${NAME}.md`],
    absent: { selector: "planner-*", reports: "nothing-at-all" },
  },
  {
    label: "rule",
    type: "rule",
    source: ({ workspace }) => writeLocalRulePackage(workspace.root, { name: NAME }),
    selector: NAME,
    retained: ["AGENTS.md"],
    absent: { selector: "absent-rule", reports: "nothing-at-all" },
  },
  {
    label: "hook",
    type: "hook",
    source: ({ workspace }) => writeLocalHookPackage(workspace.root, { name: NAME }),
    selector: NAME,
    retained: [".claude/settings.json"],
    absent: { selector: "absent-hooks", reports: "nothing-at-all" },
  },
  {
    label: "knowledge bundle",
    type: "knowledge",
    source: ({ workspace }) => writeLocalKnowledgePackage(workspace.root, { name: NAME }),
    selector: NAME,
    retained: ["axm.lock"],
    absent: { selector: "absent-bundle", reports: "nothing-at-all" },
  },
  {
    label: "MCP connection",
    type: "mcp-server",
    source: ({ registry }) => {
      registry.writeMcp(NAME, [{ version: "1.0.0" }]);
      return `@acme/mcps/${NAME}`;
    },
    selector: NAME,
    retained: [".mcp.json"],
    absent: { selector: "missing", reports: "a-unit-that-withdraws-nothing" },
  },
  {
    label: "pack",
    type: "pack",
    source: ({ registry }) => {
      registry.writeSkill("member", [{ version: "1.0.0", body: "Member guidance." }]);
      registry.writePack(NAME, [
        { version: "1.0.0", dependencies: { "@acme/skills/member": "^1.0.0" } },
      ]);
      return `@acme/packs/${NAME}`;
    },
    selector: NAME,
    retained: [".claude/skills/member"],
    absent: { selector: "absent-pack", reports: "nothing-at-all" },
  },
];

describe("Uninstall preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const world = (): { workspace: LifecycleFixture; registry: FileRegistry } => {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    const workspace = makeLifecycleFixture({
      sources: "live",
      settings: { agents: ["claude-code"], sources: [registry.source] },
    });
    cleanups.push(workspace.cleanup);
    return { workspace, registry };
  };

  it.effect.each(rows)(
    "a previewed $label uninstall reports the removal and writes nothing",
    ({ type, source, selector, retained }) => {
      const { workspace, registry } = world();
      const named = source({ workspace, registry });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({ type, subject: { kind: "source", source: named } }),
            );
            for (const realized of retained) {
              expect(workspace.exists(realized)).toBe(true);
            }
            const before = workspace.snapshot();
            const homeBefore = workspace.homeSnapshot();

            const resolution = yield* previewUninstall(uninstallRequest({ type, selector }));

            expect(resolution.mode).toBe("preview");
            expect(deriveOperationOutcome(resolution)).toBe("previewed");
            expect(workspace.snapshot()).toEqual(before);
            expect(workspace.homeSnapshot()).toEqual(homeBefore);
            for (const realized of retained) {
              expect(workspace.exists(realized)).toBe(true);
            }
            expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect.each(rows)(
    "a previewed $label uninstall matching nothing desired withdraws nothing and writes nothing",
    ({ type, source, retained, absent }) => {
      const { workspace, registry } = world();
      const named = source({ workspace, registry });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({ type, subject: { kind: "source", source: named } }),
            );
            const before = workspace.snapshot();
            const homeBefore = workspace.homeSnapshot();

            const resolution = yield* previewUninstall(
              uninstallRequest({ type, selector: absent.selector }),
            );

            expect(resolution.mode).toBe("preview");
            if (absent.reports === "nothing-at-all") {
              expect(deriveOperationOutcome(resolution)).toBe("no-op");
              expect(resolution.units).toEqual([]);
            } else {
              expect(deriveOperationOutcome(resolution)).toBe("previewed");
              // Every row of one ledger names its unit in the same form, so
              // the label states the type the selector left implicit.
              expect(resolution.units).toMatchObject([
                { label: `${toExtensionTypePlural(type)}/${absent.selector}`, state: "ready" },
              ]);
              // A unit with no artifact declares no target to withdraw.
              expect(resolution.units.map((unit) => unit.artifact)).toEqual([undefined]);
            }
            // What the workspace does desire is untouched, and so is
            // everything else under the project root and the user home.
            expect(workspace.snapshot()).toEqual(before);
            expect(workspace.homeSnapshot()).toEqual(homeBefore);
            for (const realized of retained) {
              expect(workspace.exists(realized)).toBe(true);
            }
            expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("a previewed removal of an invalid target refuses and writes nothing", () => {
    const { workspace } = world();
    const named = writeLocalSkillPackage(workspace.root, { name: NAME });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({ type: "skill", subject: { kind: "source", source: named } }),
          );
          const before = workspace.snapshot();

          // The root form accepts only a registry FQN, and `@acme/skills` is
          // an owner and a type with no extension name.
          const failure = yield* previewUninstall(
            uninstallRequest({ selector: "@acme/skills" }),
          ).pipe(Effect.flip);

          expect(failure).toBeInstanceOf(OperationRefused);
          if (failure instanceof OperationRefused) {
            expect(failure.category).toBe("validation");
          }
          expect(workspace.snapshot()).toEqual(before);
          expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
