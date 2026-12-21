import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { handleDemote } from "../demote/command.js";
import { handleInstall } from "../install/handler.js";
import { handleUpdate } from "../update/handler.js";
import { handleWorkspaceUpdate } from "../update/workspace-update-handler.js";
import {
  makeInstallPlanInvocation,
  makePublicPositionalPlanInvocation,
  narrowInstallSelection,
  retrySuggestion,
} from "./confirmation-recovery.js";

import {
  StepFailure,
  confirmationRecoverySuggestions,
  recoveryOption,
  recoverySwitch,
  protectedRecoveryValue,
  type UnitResult,
} from "@agentxm/workspace-kernel/operations";
import { makeSpecWorkspace, writeLocalSkillPackage } from "../../test-support/install-harness.js";
import { writeAuthoredSkill } from "../../test-support/publish-harness.js";
import { admitRecoveryArgv } from "../../test-support/recovery-argv-admission.js";
import { withCommandRoute } from "../../test-support/test-helpers.js";
import { makeFileRegistry, type FileRegistry } from "@agentxm/registry-client/testing";

const SKILL = "review";
const FQN = `@acme/skills/${SKILL}`;
const SECRET = "supersecrettoken";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The recovery the blocked resolution offers as its escape. */
const escapeOf = (data: unknown): { readonly description?: string; readonly cmd?: string } => {
  const result = isRecord(data) ? data["result"] : undefined;
  const blocking = isRecord(result) ? result["blocking"] : undefined;
  const escape = isRecord(blocking) ? blocking["escape"] : undefined;
  if (!isRecord(escape)) return {};
  return {
    ...(typeof escape["description"] === "string" ? { description: escape["description"] } : {}),
    ...(typeof escape["cmd"] === "string" ? { cmd: escape["cmd"] } : {}),
  };
};

/** These fixtures use unquoted tokens; replay never evaluates a shell command. */
const argvOf = (cmd: string): ReadonlyArray<string> => {
  expect(cmd).toMatch(/^[A-Za-z0-9_@%+=:,./^ -]+$/u);
  const [program, ...rest] = cmd.split(" ");
  expect(program).toBe("axm");
  return rest;
};

/** Republish the skill's Registry index under a different publisher binding. */
const republishUnderBinding = (registry: FileRegistry, name: string, binding: string): void => {
  const indexPath = path.join(registry.root, "extensions", "@acme", "skills", name, "index.json");
  const index: unknown = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  if (!isRecord(index)) throw new Error(`Registry index for ${name} is not an object`);
  fs.writeFileSync(
    indexPath,
    `${JSON.stringify({ ...index, publisherBindingId: binding }, null, 2)}\n`,
  );
};

describe("Approval-required recovery", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const authoredWorkspace = () => {
    const workspace = makeSpecWorkspace({
      machine: true,
      flags: { json: true },
      settings: { owner: "@acme", skills: { [SKILL]: "workspace" } },
    });
    cleanups.push(workspace.cleanup);
    writeAuthoredSkill(workspace.root, { name: SKILL });
    const replacement = writeLocalSkillPackage(workspace.root, {
      name: SKILL,
      body: "Replacement guidance.",
    });
    return { workspace, replacement };
  };

  it.effect(
    "a route with advance approval names a replay carrying the flag that the parser accepts",
    () =>
      Effect.gen(function* () {
        const { workspace, replacement } = authoredWorkspace();

        yield* handleDemote({ fqn: FQN, source: replacement, yes: false, preview: false }).pipe(
          withCommandRoute("demote"),
          Effect.provide(workspace.layer),
        );

        const [entry] = workspace.rendererState.results;
        expect(entry).toMatchObject({
          outcome: "blocked",
          result: { blocking: { class: "approval-required" } },
        });
        const escape = escapeOf(entry);
        expect(escape.cmd).toBeDefined();
        const argv = argvOf(escape.cmd ?? "");
        expect(argv).toContain("--yes");
        expect(argv.slice(0, 1)).toEqual(["demote"]);
        expect(yield* admitRecoveryArgv(argv, ["demote"])).toMatchObject({
          fqn: FQN,
          source: replacement,
          yes: true,
        });
        const missingSource = argv.filter((token) => token !== replacement);
        expect(missingSource).toHaveLength(argv.length - 1);
        const refused = yield* admitRecoveryArgv(missingSource, ["demote"]).pipe(Effect.exit);
        expect(Exit.isFailure(refused)).toBe(true);
      }),
  );

  it.effect(
    "a route without advance approval names an interactive rerun that the parser accepts",
    () =>
      Effect.gen(function* () {
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeSkill(SKILL, [{ version: "1.0.0", body: "First guidance." }]);
        const workspace = makeSpecWorkspace({
          machine: true,
          flags: { nonInteractive: true, json: true },
          settings: { sources: [registry.source] },
        });
        cleanups.push(workspace.cleanup);
        yield* handleInstall({
          type: Option.none(),
          source: Option.some(FQN),
          selectors: {},
          all: false,
          preview: false,
          bind: [],
          bindEnv: [],
          localName: Option.none(),
          bundled: false,
        }).pipe(Effect.provide(workspace.layer));
        registry.writeSkill(SKILL, [
          { version: "2.0.0", body: "Second guidance." },
          { version: "1.0.0", body: "First guidance." },
        ]);
        republishUnderBinding(registry, SKILL, "hbnd_other");
        workspace.rendererState.results.splice(0);

        yield* handleWorkspaceUpdate({
          planName: "Update skills",
          flags: { preview: false },
          selector: { resourceType: "skill", source: Option.none(), nameFilters: [] },
        }).pipe(withCommandRoute("skills", "update"), Effect.provide(workspace.layer));

        const [entry] = workspace.rendererState.results;
        expect(entry).toMatchObject({
          outcome: "blocked",
          result: {
            blocking: { class: "approval-required", subject: "publisher-ownership-change" },
          },
        });
        const escape = escapeOf(entry);
        expect(escape.description).toContain("Approve interactively");
        expect(escape.cmd).toBeDefined();
        const argv = argvOf(escape.cmd ?? "");
        expect(argv.slice(0, 2)).toEqual(["skills", "update"]);
        expect(argv).not.toContain("--yes");
        expect(argv).not.toContain("--json");
        expect(argv).not.toContain("--non-interactive");
        yield* admitRecoveryArgv(argv, ["skills", "update"]);
        expect(workspace.readLockfileText()).toContain('publisher = "hbnd_test"');
      }),
  );

  it.effect(
    "a targeted update without advance approval names an interactive rerun that keeps its target",
    () =>
      Effect.gen(function* () {
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeSkill(SKILL, [{ version: "1.0.0", body: "First guidance." }]);
        const workspace = makeSpecWorkspace({
          machine: true,
          flags: { nonInteractive: true, json: true },
          settings: { sources: [registry.source] },
        });
        cleanups.push(workspace.cleanup);
        yield* handleInstall({
          type: Option.none(),
          source: Option.some(FQN),
          selectors: {},
          all: false,
          preview: false,
          bind: [],
          bindEnv: [],
          localName: Option.none(),
          bundled: false,
        }).pipe(Effect.provide(workspace.layer));
        registry.writeSkill(SKILL, [
          { version: "2.0.0", body: "Second guidance." },
          { version: "1.0.0", body: "First guidance." },
        ]);
        republishUnderBinding(registry, SKILL, "hbnd_other");
        workspace.rendererState.results.splice(0);

        yield* handleUpdate({ source: Option.some(FQN), reinstall: false, preview: false }).pipe(
          withCommandRoute("update"),
          Effect.provide(workspace.layer),
        );

        const [entry] = workspace.rendererState.results;
        expect(entry).toMatchObject({
          outcome: "blocked",
          result: {
            blocking: { class: "approval-required", subject: "publisher-ownership-change" },
          },
        });
        const escape = escapeOf(entry);
        expect(escape.description).toContain("Approve interactively");
        const argv = argvOf(escape.cmd ?? "");
        expect(argv[0]).toBe("update");
        expect(argv).toContain(FQN);
        expect(argv).not.toContain("--json");
        expect(argv).not.toContain("--non-interactive");
        expect(yield* admitRecoveryArgv(argv, ["update"])).toMatchObject({
          source: Option.some(FQN),
        });
        expect(workspace.readLockfileText()).toContain('publisher = "hbnd_test"');
      }),
  );

  it.effect("an activation route names an interactive rerun carrying its name", () =>
    Effect.gen(function* () {
      const { recovery } = yield* makePublicPositionalPlanInvocation({ preview: false }, [
        SKILL,
      ]).pipe(withCommandRoute("skills", "enable"));
      const [escape] = confirmationRecoverySuggestions(recovery, "interactive");
      const argv = argvOf(escape?.cmd ?? "");
      expect(argv.slice(0, 2)).toEqual(["skills", "enable"]);
      expect(yield* admitRecoveryArgv(argv, ["skills", "enable"])).toMatchObject({ name: SKILL });
    }),
  );

  const unsettledExtension = (id: string, label: string): UnitResult<unknown> => ({
    id,
    label,
    state: "failed",
    error: new StepFailure({ category: "network", detail: "Registry unreachable." }),
  });

  it.effect("a partial install retries the selection narrowed to the units still waiting", () =>
    Effect.gen(function* () {
      const source = "./extensions";
      const { recovery } = yield* makeInstallPlanInvocation(
        { preview: false },
        [source],
        [
          recoverySwitch("--all", true),
          recoverySwitch("--bundled", false),
          recoverySwitch("--ignore-release-age", true),
        ],
      ).pipe(withCommandRoute("install"));
      const unsettled = [
        unsettledExtension("skill:alpha", "skills/alpha"),
        unsettledExtension("rule:safe-shell", "rules/safe-shell"),
      ];

      const retry = retrySuggestion(
        "Try the extensions that did not install again",
        narrowInstallSelection(recovery, unsettled),
      );

      const argv = argvOf(retry.cmd ?? "");
      expect(argv[0]).toBe("install");
      expect(argv).toContain(source);
      expect(argv).toContain("--ignore-release-age");
      expect(argv).not.toContain("--all");
      expect(yield* admitRecoveryArgv(argv, ["install"])).toMatchObject({
        source,
        skill: ["alpha"],
        rule: ["safe-shell"],
        all: false,
        ignoreReleaseAge: true,
      });
    }),
  );

  it.effect(
    "a partial install whose invocation cannot be echoed safely is described without a replay",
    () =>
      Effect.gen(function* () {
        const { recovery } = yield* makeInstallPlanInvocation(
          { preview: false },
          ["@acme/mcps/context"],
          [recoveryOption("--env", protectedRecoveryValue())],
        ).pipe(withCommandRoute("mcps", "install"));

        const retry = retrySuggestion(
          "Try the extension that did not install again",
          narrowInstallSelection(recovery, [
            unsettledExtension("mcp-server:context", "mcps/context"),
          ]),
        );

        expect(retry.cmd).toBeUndefined();
        expect(retry.description).toBe("Try the extension that did not install again");
      }),
  );

  it.effect(
    "a request carrying a protected value is described without a replay and without the value",
    () =>
      Effect.gen(function* () {
        const { workspace, replacement } = authoredWorkspace();
        // A credential-bearing locator resolves to the same local package but
        // must never be echoed back in a suggested command.
        const protectedSource = `file://${replacement}?token=${SECRET}`;

        yield* handleDemote({ fqn: FQN, source: protectedSource, yes: false, preview: false }).pipe(
          Effect.provide(workspace.layer),
        );

        const [entry] = workspace.rendererState.results;
        expect(entry).toMatchObject({
          outcome: "blocked",
          result: { blocking: { class: "approval-required" } },
        });
        const escape = escapeOf(entry);
        expect(escape.cmd).toBeUndefined();
        expect(escape.description).toContain("--yes");
        const rendered = JSON.stringify({
          document: entry,
          suggestions: workspace.rendererState.suggestions,
        });
        expect(rendered).not.toContain(SECRET);
        expect(rendered).not.toContain("token=");
        expect(workspace.readSettings()).toMatchObject({ skills: { [SKILL]: "workspace" } });
      }),
  );

  // The built-CLI replay — running the emitted advance-approval command and
  // observing the workspace transition it produces — needs a real process.
  // It runs in `apps/cli-e2e/src/approval-required-recovery.e2e.test.ts`,
  // bound to this requirement through its dotspec verification entry.
});
