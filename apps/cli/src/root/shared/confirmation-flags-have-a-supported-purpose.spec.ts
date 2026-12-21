import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { handleDemote } from "../demote/command.js";
import { handleLogin } from "../auth/login.js";
import { handleInit } from "../init.js";
import { rootCommand } from "../../app.js";
import { registeredCommandCapabilities } from "./command-capabilities.js";

import { defineSpecification } from "@agentxm/specification-metadata";
import { formatCommandPath } from "../../test-support/command-tree-test-helpers.js";
import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import {
  DEVICE_USER_CODE,
  EXISTING_ACCESS_TOKEN,
  EXISTING_HANDLE,
  LOGIN_REGISTRY_HOST,
  makeLoginSpecContext,
} from "../../test-support/login-harness.js";
import { unrecognizedOptions } from "../../test-support/parser-probe.js";
import { writeAuthoredSkill } from "../../test-support/publish-harness.js";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { makeSetupSpecContext } from "../../test-support/setup-harness.js";
import { withCommandRoute } from "../../test-support/test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/confirmation-flags-have-a-supported-purpose",
  title: "Advance approval is offered only where it settles one documented decision",
  statement:
    "A command shall accept the advance-approval flag only when it documents the one confirmation that flag settles, an invocation carrying the flag shall change that command's outcome exactly as documented, and every other command shall reject the flag and its short spelling before any work begins.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation"],
  boundaryRationale:
    "The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.",
  boundary: "platform",
  methods: ["contract", "example"],
  derivedFrom: [
    "cli/demote/preview-is-pure",
    "cli/setup/unattended-apply-requires-explicit-intent",
    "cli/login/preapproval-requests-new-sign-in",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

/**
 * The one decision advance approval settles on each route that offers it,
 * keyed by the route's full spelling. The architecture gate reads these
 * spellings from this file, so a route that gains the flag without a purpose
 * fixture here fails that gate rather than shipping an unexplained flag.
 */
const PREAPPROVAL_PURPOSES: Readonly<Record<string, string>> = {
  "axm demote": "replacing workspace source authority with an external extension",
  "axm init": "initializing a workspace with explicit scope and agents",
  "axm login": "starting a new sign-in when a valid session already exists",
};

const routes = registeredCommandCapabilities(rootCommand).map(({ path, capabilities }) => ({
  path,
  preapproval: (capabilities?.preapproval ?? null) !== null,
}));

const SKILL = "review";
const FQN = `@acme/skills/${SKILL}`;

describe("Advance approval", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it("documents a purpose for exactly the routes whose capabilities declare preapproval", () => {
    expect(Object.keys(PREAPPROVAL_PURPOSES).sort()).toEqual(
      routes
        .filter((route) => route.preapproval)
        .map((route) => formatCommandPath(route.path))
        .sort(),
    );
    for (const purpose of Object.values(PREAPPROVAL_PURPOSES)) {
      expect(purpose.length).toBeGreaterThan(0);
    }
  });

  it.effect("every route accepts or rejects both spellings exactly as its capabilities state", () =>
    Effect.gen(function* () {
      const disagreements: Array<string> = [];
      for (const route of routes) {
        const unrecognized = yield* unrecognizedOptions([...route.path, "--yes", "-y"]);
        const rejectsLong = unrecognized.includes("--yes");
        const rejectsShort = unrecognized.includes("-y");
        const agrees = route.preapproval
          ? !rejectsLong && !rejectsShort
          : rejectsLong && rejectsShort;
        if (!agrees) {
          disagreements.push(
            `${formatCommandPath(route.path)}: unrecognized ${unrecognized.join(" ")}`,
          );
        }
      }
      expect(disagreements).toEqual([]);
      // The registered tree is the complete surface, not a sample.
      expect(routes.length).toBeGreaterThan(100);
    }),
  );

  describe("axm demote", () => {
    /**
     * A workspace that authors the skill while the configured Registry serves
     * the same skill, so demotion has an externally sourced replacement to
     * take authority from the workspace.
     */
    const authoredWithRegistryReplacement = () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill(SKILL, [{ version: "1.0.0", body: "Registry guidance." }]);
      const workspace = makeSpecWorkspace({
        machine: true,
        flags: { json: true },
        settings: {
          owner: "@acme",
          skills: { [SKILL]: "workspace" },
          sources: [registry.source],
        },
      });
      cleanups.push(workspace.cleanup);
      writeAuthoredSkill(workspace.root, { name: SKILL });
      return workspace;
    };

    const demote = (yes: boolean) =>
      handleDemote({ fqn: FQN, source: FQN, yes, preview: false }).pipe(withCommandRoute("demote"));

    it.effect(
      "an unattended apply without approval stops before replacing authority and names the flag",
      () =>
        Effect.gen(function* () {
          const workspace = authoredWithRegistryReplacement();

          yield* demote(false).pipe(Effect.provide(workspace.layer));

          expect(workspace.resolvePlanState.confirmApplyChangesCalls).toEqual([]);
          const [entry] = workspace.rendererState.results;
          expect(entry?.ok).toBe(false);
          expect(entry).toMatchObject({
            outcome: "blocked",
            result: {
              counts: { committed: 0 },
              blocking: {
                class: "approval-required",
                subject: "replace-workspace-authority",
                escape: { cmd: expect.stringContaining("--yes") },
              },
            },
          });
          expect(workspace.readSettings()).toMatchObject({ skills: { [SKILL]: "workspace" } });
          expect(workspace.exists(`skills/${SKILL}/skill.json`)).toBe(true);
          expect(workspace.readLockfileText()).not.toContain("publisher = ");
        }),
    );

    it.effect("the same apply with approval replaces workspace authority without a prompt", () =>
      Effect.gen(function* () {
        const workspace = authoredWithRegistryReplacement();

        yield* demote(true).pipe(Effect.provide(workspace.layer));

        expect(workspace.resolvePlanState.confirmApplyChangesCalls).toEqual([]);
        const [entry] = workspace.rendererState.results;
        expect(entry).toMatchObject({
          outcome: "applied",
          result: { counts: { committed: 1 } },
        });
        expect(workspace.readSettings()).toMatchObject({ skills: { [SKILL]: `test:${FQN}` } });
        expect(workspace.readLockfileText()).toContain('version = "1.0.0"');
        expect(workspace.exists(`skills/${SKILL}`)).toBe(false);
      }),
    );
  });

  describe("axm init", () => {
    const unattended = () => {
      const context = makeSetupSpecContext({
        machine: true,
        flags: { nonInteractive: true, json: true },
        recordWrites: true,
      });
      cleanups.push(context.cleanup);
      return context;
    };

    it.effect(
      "a fresh unattended apply without approval stops as approval required and writes nothing",
      () =>
        Effect.gen(function* () {
          const context = unattended();

          const exit = yield* handleInit({
            scope: "project",
            scopeExplicit: true,
            agents: ["claude-code"],
          }).pipe(Effect.provide(context.layer), Effect.exit);

          expect(exit).toEqual(Exit.succeed({ _tag: "ProcessOutcome", exitCode: 2 }));
          const entry = context.rendererState.results.at(-1);
          expect(entry?.ok).toBe(false);
          expect(entry).toMatchObject({
            outcome: "blocked",
            result: { status: "approval-required", changed: false },
          });
          expect(context.promptState.selectAgentsCalls).toEqual([]);
          expect(context.promptState.confirmSetupPlanCalls).toEqual([]);
          expect(context.writes).toEqual([]);
          expect(context.exists("axm.json")).toBe(false);
          expect(context.exists(".axm")).toBe(false);
        }),
    );

    it.effect(
      "the same apply with approval, an explicit scope, and explicit agents initializes the workspace",
      () =>
        Effect.gen(function* () {
          const context = unattended();

          yield* handleInit({
            scope: "project",
            scopeExplicit: true,
            agents: ["claude-code"],
            yes: true,
          }).pipe(Effect.provide(context.layer));

          expect(context.rendererState.results[0]).toMatchObject({
            outcome: "applied",
            result: { status: "initialized", changed: true, agents: [{ id: "claude-code" }] },
          });
          expect(context.promptState.selectAgentsCalls).toEqual([]);
          expect(context.promptState.confirmSetupPlanCalls).toEqual([]);
          expect(context.exists("axm.json")).toBe(true);
          expect(context.exists("axm.lock")).toBe(true);
        }),
    );
  });

  describe("axm login", () => {
    const signedInUnattended = () =>
      makeLoginSpecContext({
        machine: true,
        flags: { nonInteractive: true, json: true },
        validSession: true,
      });

    it.effect("a valid session without approval is kept as an already-signed-in no-op", () =>
      Effect.gen(function* () {
        const context = signedInUnattended();

        yield* handleLogin({ yes: false, deviceCode: true }).pipe(Effect.provide(context.layer));

        expect(context.deviceFlowStarts).toEqual([]);
        expect(yield* context.storedAccessToken).toBe(EXISTING_ACCESS_TOKEN);
        expect(context.rendererState.results.at(-1)).toMatchObject({
          result: {
            status: "already-logged-in",
            registryHost: LOGIN_REGISTRY_HOST,
            handle: EXISTING_HANDLE,
          },
        });
      }),
    );

    it.effect("the same request with approval starts a new sign-in", () =>
      Effect.gen(function* () {
        const context = signedInUnattended();

        yield* handleLogin({ yes: true, deviceCode: true }).pipe(Effect.provide(context.layer));

        expect(context.deviceFlowStarts).toHaveLength(1);
        expect(context.rendererState.results.at(-1)).toMatchObject({
          result: { status: "pending-human", userCode: DEVICE_USER_CODE },
        });
      }),
    );
  });
});
