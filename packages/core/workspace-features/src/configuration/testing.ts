import * as path from "node:path";
import {
  WorkspaceFileWriteLocksLive,
} from "@agentxm/workspace-kernel/settlement/live";
/**
 * @agentxm/workspace-features/configuration deterministic fixtures and ports.
 *
 * A throwaway workspace with settings, lockfile, and agent-native files
 * written as the product writes them, plus every service a configuration use
 * case reads or writes through: the workspace state and its transaction
 * scope, the projection capability, the rule manager, and the plan pipeline's
 * per-invocation services with a recording interaction port. Production
 * source never imports this module.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import {
  AgentDetectionRoots,
} from "@agentxm/workspace-kernel/agent-adapters";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  ResolvePlanInteractionTest,
  type ResolvePlanInteractionTestState,
} from "@agentxm/workspace-kernel/planning/testing";
import { NoProjectionParticipants } from "@agentxm/workspace-kernel/projection/testing";
import { WorkspaceInvariantFactsLive } from "@agentxm/workspace-kernel/projection/live";

import {
  makeWorkspaceWorld,
  refusingSourceProviders,
  withKindManagers,
} from "../testing/workspace-world.js";
import {
  WorkspaceInitializationInteraction,
  type WorkspaceInitializationInteractionService,
} from "./setup/initialization-interaction.js";

export interface ConfigurationFixtureOptions {
  /** Borrow one coordinator for related workspaces; the supplying fixture owns cleanup. */
  readonly boundaryClaimsDirectory?: string | undefined;
  readonly scope?: WorkspaceScope;
  /** Settings document for the selected scope; written as authored. */
  readonly settings?: Readonly<Record<string, unknown>>;
  /** Lockfile document for the selected scope; `lockfileVersion` is supplied. */
  readonly lockfile?: Readonly<Record<string, unknown>>;
  /** Extra files written into the project root, keyed by relative path. */
  readonly files?: Readonly<Record<string, string>>;
  /** Extra files written into the pinned user home, keyed by relative path. */
  readonly homeFiles?: Readonly<Record<string, string>>;
  /**
   * Agent executables the machine reports as present. Detection consults this
   * alongside the workspace's own marker directories, so a fixture that leaves
   * it empty observes detection from workspace evidence alone.
   */
  readonly installedExecutables?: ReadonlyArray<string>;
}

/**
 * A throwaway workspace with every service a configuration use case needs
 * over it, and a pinned user home so a project-scope run can be shown to
 * leave the user scope alone. File setup can throw on I/O failure. Call
 * `cleanup` after use to release both directories.
 *
 * @example
 * ```ts
 * import { makeConfigurationFixture } from "@agentxm/workspace-features/configuration/testing"
 * const fixture = makeConfigurationFixture({ settings: { agents: ["codex"] } })
 * fixture.cleanup()
 * ```
 */
export const makeConfigurationFixture = (options: ConfigurationFixtureOptions = {}) => {
  const interaction = ResolvePlanInteractionTest();
  // The fixture provides the kinds' managers but no aggregate participant registry.
  const world = makeWorkspaceWorld({
    prefix: "axm-configuration-",
    scope: options.scope,
    boundaryClaimsDirectory: options.boundaryClaimsDirectory,
    settings: options.settings,
    lockfile: options.lockfile,
    files: options.files,
    homeFiles: options.homeFiles,
    installedExecutables: options.installedExecutables,
    ports: Layer.mergeAll(interaction.layer, NoProjectionParticipants, refusingSourceProviders),
  });
  const servicesWithoutDetectionRoots = withKindManagers(
    Layer.provideMerge(WorkspaceInvariantFactsLive, world.projection),
  ).pipe(Layer.provideMerge(WorkspaceFileWriteLocksLive));
  const services = Layer.merge(
    servicesWithoutDetectionRoots,
    Layer.succeed(AgentDetectionRoots, {
      home: world.home,
      configHome: path.join(world.home, ".config"),
    }),
  );
  const {
    root,
    home,
    workspaceRoot,
    writeFile,
    writeHomeFile,
    readFile,
    exists,
    snapshot,
    homeSnapshot,
    cleanup,
  } = world;

  return {
    boundaryClaimsDirectory: world.boundaryClaimsDirectory,
    root,
    home,
    workspaceRoot,
    writeFile,
    writeHomeFile,
    readFile,
    exists,
    /** Every file under the project root. */
    snapshot,
    /** Every file under the pinned user home. */
    homeSnapshot,
    /** What the plan interaction port was asked to present and confirm. */
    interactionState: (): ResolvePlanInteractionTestState => interaction.state,
    provide: <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.provide(services)),
    cleanup,
  };
};

export type ConfigurationFixture = ReturnType<typeof makeConfigurationFixture>;

type Interaction = WorkspaceInitializationInteractionService;
type RecordedCalls = {
  readonly [K in keyof Interaction as `${K}Calls`]: Array<Parameters<Interaction[K]>[0]>;
};

/** Calls observed by a setup fixture in invocation order for each interaction. */
export type WorkspaceInitializationInteractionTestState = {
  readonly [K in keyof RecordedCalls]: Readonly<RecordedCalls[K]>;
};

/**
 * Record setup interactions and answer with fixture defaults or supplied
 * overrides. Overrides retain the service's typed refusal and cancellation
 * channels. The agent scan is recorded without prompting.
 *
 * @example
 * ```ts
 * import { WorkspaceInitializationInteractionTest } from "@agentxm/workspace-features/configuration/testing"
 * const { layer, state } = WorkspaceInitializationInteractionTest()
 * ```
 */
export const WorkspaceInitializationInteractionTest = (
  overrides: Partial<Omit<Interaction, "presentAgentScan">> = {},
): {
  readonly layer: Layer.Layer<WorkspaceInitializationInteraction>;
  readonly state: WorkspaceInitializationInteractionTestState;
} => {
  const state: RecordedCalls = {
    selectAgentsCalls: [],
    confirmInstructionSyncCalls: [],
    selectInstructionSourceCalls: [],
    confirmSetupPlanCalls: [],
    presentAgentScanCalls: [],
    presentSetupPlanCalls: [],
  };

  const layer = Layer.succeed(WorkspaceInitializationInteraction, {
    selectAgents: (options) =>
      Effect.gen(function* () {
        state.selectAgentsCalls.push(options);
        return yield* (
          overrides.selectAgents?.(options) ??
          Effect.succeed([...new Set([...options.configuredIds, ...options.suggestedIds])])
        );
      }),
    confirmInstructionSync: (options) =>
      Effect.gen(function* () {
        state.confirmInstructionSyncCalls.push(options);
        return yield* (
          overrides.confirmInstructionSync?.(options) ?? Effect.succeed(options.enabled)
        );
      }),
    selectInstructionSource: (options) =>
      Effect.gen(function* () {
        state.selectInstructionSourceCalls.push(options);
        return yield* (
          overrides.selectInstructionSource?.(options) ?? Effect.succeed(options.defaultFileName)
        );
      }),
    confirmSetupPlan: (agentCount) =>
      Effect.gen(function* () {
        state.confirmSetupPlanCalls.push(agentCount);
        return yield* overrides.confirmSetupPlan?.(agentCount) ?? Effect.succeed(true);
      }),
    presentAgentScan: (scan) =>
      Effect.sync(() => {
        state.presentAgentScanCalls.push(scan);
      }),
    presentSetupPlan: (rows) =>
      Effect.gen(function* () {
        state.presentSetupPlanCalls.push(rows);
        if (overrides.presentSetupPlan !== undefined) yield* overrides.presentSetupPlan(rows);
      }),
  } satisfies WorkspaceInitializationInteractionService);

  return { layer, state };
};
