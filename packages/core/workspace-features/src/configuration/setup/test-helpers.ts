/**
 * Driving the setup use case from this package's own tests and
 * specifications: settle the request, run it, and describe what it settled.
 * The bundled AXM skill is the application's step, so a feature-level run
 * reports it as not installed.
 */

import * as path from "node:path";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import type { WorkspaceStateOptions } from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceLayerTest } from "@agentxm/workspace-kernel/workspace-state/testing";

import {
  WorkspaceTransactionScopesLive,
  WorkspaceFileWriteLocksLive,
} from "@agentxm/workspace-kernel/settlement/live";
import { WorkspaceBoundaryClaimsTest } from "@agentxm/workspace-kernel/settlement/testing";
import {
  AgentExecutableResolver,
  AgentDetectionRoots,
} from "@agentxm/workspace-kernel/agent-adapters";
import { makeWorkspaceDirectories } from "../../testing/workspace-world.js";
import { WorkspaceInitializationInteractionTest } from "../testing.js";
import { SetupWorkspace } from "../index.js";
import type { SetupWorkspaceRequest } from "./setup-workspace.js";

/** Bind setup's authority to its selected scope while the workspace is still absent. */
export const setupWorkspaceTestLayer = (options: WorkspaceStateOptions) =>
  Layer.provideMerge(
    Layer.merge(CodingAgentRepositoryLive, NativeWriteAuthorityLive),
    WorkspaceLayerTest({ ...options, allowUninitialized: true }),
  );

export const runSetup = (request: SetupWorkspaceRequest) =>
  Effect.gen(function* () {
    const prepared = yield* SetupWorkspace.prepare(request);
    if (prepared._tag === "ApprovalRequired") return prepared;
    const transition = yield* SetupWorkspace.previewOrApply(prepared);
    const outcome = yield* SetupWorkspace.report({
      candidate: prepared,
      transition,
      bundledSkill: { installed: false, version: "0.0.0-fixture" },
    });
    return { candidate: prepared, transition, outcome };
  }).pipe(Effect.provide(setupWorkspaceTestLayer(request)));

interface SetupFixtureOptions {
  /** Borrow one coordinator for related workspaces; the supplying fixture owns cleanup. */
  readonly boundaryClaimsDirectory?: string | undefined;
  /** Canned answers for the prompts an interactive setup raises. */
  readonly selectAgents?: ReadonlyArray<string>;
  readonly confirmSetupPlan?: boolean;
  readonly syncInstructions?: boolean;
  /** Files written into the bare project directory before setup runs. */
  readonly files?: Readonly<Record<string, string>>;
  /** Files written into the pinned user home before setup runs. */
  readonly homeFiles?: Readonly<Record<string, string>>;
  /** Agent executables the machine reports as present. */
  readonly installedExecutables?: ReadonlyArray<string>;
}

/**
 * A bare directory and the services setup needs to turn it into a workspace.
 *
 * Setup builds its own workspace, so this fixture deliberately provides no
 * workspace state: only the platform-adjacent ports it reads — the pinned
 * user home, the executable probe, and a recording
 * initialization-interaction port whose calls are the evidence channel for
 * every claim about what setup asked.
 */
export const makeSetupFixture = (options: SetupFixtureOptions = {}) => {
  const directories = makeWorkspaceDirectories({
    prefix: "axm-setup-",
    boundaryClaimsDirectory: options.boundaryClaimsDirectory,
    bare: true,
    files: options.files,
    homeFiles: options.homeFiles,
  });
  const {
    root,
    home,
    writeFile,
    writeHomeFile,
    readFile,
    exists,
    snapshot,
    homeSnapshot,
    cleanup,
  } = directories;

  const interaction = WorkspaceInitializationInteractionTest({
    ...(options.selectAgents === undefined
      ? {}
      : { selectAgents: () => Effect.succeed(options.selectAgents ?? []) }),
    ...(options.confirmSetupPlan === undefined
      ? {}
      : { confirmSetupPlan: () => Effect.succeed(options.confirmSetupPlan ?? true) }),
    ...(options.syncInstructions === undefined
      ? {}
      : {
          selectInstructionSource: ({ defaultFileName }) =>
            Effect.succeed<string | false>(options.syncInstructions ? defaultFileName : false),
        }),
  });
  const installedExecutables = new Set(options.installedExecutables ?? []);
  const services = Layer.mergeAll(
    WorkspaceFileWriteLocksLive,
    Layer.succeed(AgentDetectionRoots, { home, configHome: path.join(home, ".config") }),
    WorkspaceTransactionScopesLive.pipe(
      Layer.provide(WorkspaceBoundaryClaimsTest(directories.boundaryClaimsDirectory)),
    ),
    ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home, HOME: home } })),
    Layer.succeed(AgentExecutableResolver, {
      exists: (name: string) => Effect.succeed(installedExecutables.has(name)),
    }),
    interaction.layer,
  );

  return {
    boundaryClaimsDirectory: directories.boundaryClaimsDirectory,
    root,
    home,
    writeFile,
    writeHomeFile,
    readFile,
    exists,
    /** Every file under the bare project directory. */
    snapshot,
    /** Every file under the pinned user home. */
    homeSnapshot,
    /** What the initialization interaction port was asked. */
    promptState: () => interaction.state,
    provide: <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.provide(services)),
    cleanup,
  };
};

export type SetupFixture = ReturnType<typeof makeSetupFixture>;
