/** Native materialization output and adapter requirements. */
import type * as FileSystem from "effect/FileSystem";
import type * as Option from "effect/Option";
import type * as Path from "effect/Path";
import type { SourceHash } from "@agentxm/extension-model/unstable/sources/source-hash";
import type { RegistryClientFactory } from "@agentxm/registry-client";

import type { NativeWriteAuthority } from "../agent-adapters/index.js";
import type { NativeEntryRemoval, NativeLocationOutcome } from "../locations/index.js";
import type { ConfiguredAgentOutcome } from "../operations/index.js";
import type {
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  TreeIntegrity,
  WorkspaceLocation,
} from "../workspace-state/index.js";

/** Canonical acquisition keeps filesystem, client, and cleanup authority in R. */
export type CanonicalMaterializationRequirements =
  | FileSystem.FileSystem
  | NativeEntryRemoval
  | Path.Path
  | RegistryClientFactory
  | WorkspaceLocation
  | SettingsReader
  | LockfileReader
  | DesiredStateReader
  | NativeWriteAuthority;

export type ManagerRequirements = CanonicalMaterializationRequirements;

/**
 * Machine-local effects observed during the most recent materialization.
 *
 * This data is intentionally ephemeral. It supports operation output without
 * making agent-specific paths part of the shared lockfile contract.
 */
export interface MaterializationObservation {
  readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
  readonly agentOutcomes?: ReadonlyArray<ConfiguredAgentOutcome>;
  readonly agents: ReadonlyArray<string>;
  readonly targets: ReadonlyArray<{
    readonly path: string;
    readonly agentIds?: ReadonlyArray<string>;
  }>;
}

/** An empty observation, for transitions that projected nothing. */
export const NO_MATERIALIZATION_OBSERVATION: MaterializationObservation = {
  agents: [],
  targets: [],
};

/**
 * The result a projecting manager carries from `materializeInstall` to the
 * settings and lockfile writes and the step's artifact.
 */
export interface MaterializationFacts {
  readonly observation: MaterializationObservation;
  /** The integrity of the materialized tree, when the manager measured it. */
  readonly treeIntegrity: Option.Option<TreeIntegrity>;
}

/** A package install that also observes the source content hash. */
export interface HashedMaterializationFacts extends MaterializationFacts {
  readonly sourceHash: Option.Option<SourceHash>;
}
