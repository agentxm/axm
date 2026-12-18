/**
 * Shared, non-circular type declarations for the WorkspaceReadModel capability.
 *
 * Subject modules under `extensions/` and `agents/` own their payload types;
 * this file holds only subject-agnostic declarations referenced from multiple
 * places (Scope, WorkspaceExtensionKey, ActivationState, MembershipOrigin, the
 * empty-shape ExtensionStateReader contract, and the public surface contracts
 * for WorkspaceReadModel / ScopedStateApi / ScopedSourceHostsApi /
 * ScopedOwnerApi / ScopedAgentsApi).
 *
 * Source-backed cell failure channels carry per-source tagged error unions
 * imported from `errors.ts`: `SettingsReadError` for `declared` and
 * `LockfileReadError` for `locked`.
 */

import type * as Effect from "effect/Effect";
import type * as Option from "effect/Option";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import type { LockfileReadError } from "../desired/lockfile/errors.js";
import type { SettingsReadError } from "../desired/settings/errors.js";

// -----------------------------------------------------------------------------
// Scope
// -----------------------------------------------------------------------------

/**
 * Workspace scope discriminator. Project state is read from the project root;
 * user state is read from `.axm/workspace/` under the resolved user home.
 */
export type Scope = "project" | "user";

// -----------------------------------------------------------------------------
// WorkspaceExtensionKey
// -----------------------------------------------------------------------------

/**
 * Stable identity for an extension row across declared, locked, observed, and
 * projection cells. Subject modules reuse this shape for their projection rows.
 */
export interface WorkspaceExtensionKey<TType extends ExtensionType = ExtensionType> {
  readonly scope: Scope;
  readonly type: TType;
  readonly name: string;
}

// -----------------------------------------------------------------------------
// Activation
// -----------------------------------------------------------------------------

/**
 * Activation state on workspace records for subjects that support it.
 *
 * Subjects without a configurable activation flag use `enabled` by policy.
 */
export type ActivationState = "enabled" | "disabled";

// -----------------------------------------------------------------------------
// Membership origin
// -----------------------------------------------------------------------------

/**
 * A direct record carries its settings entry. A pack member carries the
 * contributing pack and member even when it has no lockfile entry or files.
 */
export type MembershipOrigin<TDeclared, TPackMember> =
  | { readonly _tag: "direct"; readonly declared: TDeclared }
  | {
      readonly _tag: "pack-member";
      readonly member: TPackMember;
      readonly pack: PackMembershipRef;
    };

/** The local pack contributing a workspace record. */
export interface PackMembershipRef {
  readonly key: WorkspaceExtensionKey<"pack">;
}

// -----------------------------------------------------------------------------
// Extension state reader (empty-shape contract)
// -----------------------------------------------------------------------------

/**
 * Empty-shape contract for the three independent layers per subject. Each
 * subject module instantiates this with its own payload types.
 *
 * The failure channels are intentionally narrow: `declared` only fails with
 * `SettingsReadError` (3 tags), `locked` only fails with
 * `LockfileReadError` (4 tags), and `observed` never fails — workspace-root
 * path-escape is validated once at provider construction (Layer-level), not
 * per cell.
 */
export interface ExtensionStateReader<TDeclared, TLocked, TObserved> {
  readonly declared: Effect.Effect<Option.Option<TDeclared>, SettingsReadError>;
  readonly locked: Effect.Effect<Option.Option<TLocked>, LockfileReadError>;
  readonly observed: Effect.Effect<TObserved>;
}

// -----------------------------------------------------------------------------
// Public scoped surfaces — concrete shapes live in `context.ts`
// -----------------------------------------------------------------------------
//
// `service.ts` (Phase 9) defines the real `ScopedStateApi`,
// `ScopedSourceHostsApi`, `ScopedOwnerApi`, and `WorkspaceReadModel`
// surfaces. They attach payload types from per-subject modules under
// `extensions/` and from `agents.ts`, which would create import cycles if
// defined here. `ScopedAgentsApi` is owned by `agents.ts` for the same reason.
