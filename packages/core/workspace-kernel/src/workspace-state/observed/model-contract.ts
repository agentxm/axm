/** The observed model's reader contract, independent of its executing services. */
import type * as Effect from "effect/Effect";
import type * as Option from "effect/Option";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { LockfileIoError, LockfileVersionUnsupported } from "../desired/lockfile/errors.js";
import type { SettingsIoError, SettingsReadError } from "../desired/settings/errors.js";
import type { SourceHostConfig } from "../desired/settings/schema.js";
import type { RawSourceBytes } from "../desired/source-bytes.js";
import type { WorkspaceLayout } from "../workspace/layout.js";
import type { ScopedAgentsApi } from "./agents.js";
import type { Warning } from "./diagnostics.js";
import type {
  HookExtensionsApi,
  KnowledgeExtensionsApi,
  McpServerExtensionsApi,
  PackExtensionsApi,
  RuleExtensionsApi,
  SkillExtensionsApi,
  SubagentExtensionsApi,
} from "./extensions/index.js";
import type { CanonicalExtensionOccurrence } from "./scanners/index.js";
import type { ScopedStateLoaders } from "./state.js";
import type { Scope } from "./types.js";

/** Scoped state cells; `raw(source)` reads cached bytes (absent → `Option.none`). */
export interface ScopedStateApi {
  readonly settings: ScopedStateLoaders["settings"];
  readonly lockfile: ScopedStateLoaders["lockfile"];
  readonly raw: (
    source: "settings" | "lockfile",
  ) => Effect.Effect<
    Option.Option<RawSourceBytes>,
    SettingsIoError | LockfileIoError | LockfileVersionUnsupported
  >;
  /**
   * The settings text parsed as plain JSON, deep-frozen and without schema
   * decoding; none when the file is absent or its text is not JSON. Parsed
   * once per read model, from the same cached bytes as `raw("settings")`.
   */
  readonly settingsJson: Effect.Effect<Option.Option<unknown>, SettingsIoError>;
}

/** Scoped source-host views over the cached settings loader. */
export interface ScopedSourceHostsApi {
  readonly declared: Effect.Effect<ReadonlyArray<SourceHostConfig>, SettingsReadError>;
  readonly effective: Effect.Effect<ReadonlyArray<SourceHostConfig>, SettingsReadError>;
  readonly registryHosts: Effect.Effect<
    ReadonlyArray<Extract<SourceHostConfig, { type: "registry" }>>,
    SettingsReadError
  >;
  readonly byName: (
    name: string,
  ) => Effect.Effect<Option.Option<SourceHostConfig>, SettingsReadError>;
}

/** Scoped owner view over the cached settings loader (declared owner; no fallback). */
export type ScopedOwnerApi = Effect.Effect<Option.Option<Handle>, SettingsReadError>;

/**
 * Workspace read model for a single scope (project or user).
 *
 * The execution owns the selected document and inventory lifetimes.
 */
export interface WorkspaceReadModel {
  readonly scope: Scope;
  readonly skills: SkillExtensionsApi;
  readonly mcpServers: McpServerExtensionsApi;
  readonly subagents: SubagentExtensionsApi;
  readonly rules: RuleExtensionsApi;
  readonly hooks: HookExtensionsApi;
  readonly knowledge: KnowledgeExtensionsApi;
  readonly packs: PackExtensionsApi;
  readonly agents: ScopedAgentsApi;
  readonly state: ScopedStateApi;
  readonly sourceHosts: ScopedSourceHostsApi;
  readonly owner: ScopedOwnerApi;
  readonly diagnostics: Effect.Effect<ReadonlyArray<Warning>>;
  readonly canonicalExtensions: Effect.Effect<ReadonlyArray<CanonicalExtensionOccurrence>>;
  /** The resolved storage layout, or none when the layout could not be resolved. */
  readonly layout: Option.Option<WorkspaceLayout>;
}
