/**
 * Compile-time type assertions for the WorkspaceReadModel shared types contract.
 *
 * Pure type-level. The file is excluded from vitest's runtime suite (see
 * `vitest.config.ts`) and included in `tsconfig.spec.json` so the assertions
 * are checked when typecheck runs. The point of this file is to keep the
 * shared interface shapes stable as later phases attach payload types.
 */

import type * as Effect from "effect/Effect";
import type * as Option from "effect/Option";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import type {
  ActivationState,
  WorkspaceExtensionKey,
  ExtensionStateReader,
  MembershipOrigin,
  PackMembershipRef,
  Scope,
} from "../types.js";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions/common";

// ---------------------------------------------------------------------------
// Scope: exactly "project" | "user", no widening
// ---------------------------------------------------------------------------

const _projectScope = "project" as const satisfies Scope;
const _userScope = "user" as const satisfies Scope;
// `Scope` SHALL contain no extra members beyond the canonical pair.
type _ScopeNoExtra = [Exclude<Scope, "project" | "user">] extends [never] ? true : false;
const _scopeNoExtra = true as const satisfies _ScopeNoExtra;
// `Scope` SHALL contain every canonical member.
type _ScopeComplete = [Exclude<"project" | "user", Scope>] extends [never] ? true : false;
const _scopeComplete = true as const satisfies _ScopeComplete;

// ---------------------------------------------------------------------------
// ActivationState: exactly "enabled" | "disabled"
// ---------------------------------------------------------------------------

const _enabled = "enabled" as const satisfies ActivationState;
const _disabled = "disabled" as const satisfies ActivationState;
type _ActivationNoExtra = [Exclude<ActivationState, "enabled" | "disabled">] extends [never]
  ? true
  : false;
const _activationNoExtra = true as const satisfies _ActivationNoExtra;
type _ActivationComplete = [Exclude<"enabled" | "disabled", ActivationState>] extends [never]
  ? true
  : false;
const _activationComplete = true as const satisfies _ActivationComplete;

// ---------------------------------------------------------------------------
// WorkspaceExtensionKey: defaults TType to ExtensionType, narrows to a literal type
// ---------------------------------------------------------------------------

const _skillKey = {
  scope: "project",
  type: "skill",
  name: decodeExtensionNameSync("some-skill"),
} as const satisfies WorkspaceExtensionKey<"skill">;

const _packKey = {
  scope: "user",
  type: "pack",
  name: decodeExtensionNameSync("team-pack"),
} as const satisfies WorkspaceExtensionKey<"pack">;

// ---------------------------------------------------------------------------
// MembershipOrigin: tagged union with `direct` | `pack-member`
// ---------------------------------------------------------------------------

interface PlaceholderDeclared {
  readonly source: string;
}
interface PlaceholderPackMember {
  readonly name: string;
}

const _directOrigin = {
  _tag: "direct",
  declared: { source: "github:owner/repo" },
} as const satisfies MembershipOrigin<PlaceholderDeclared, PlaceholderPackMember>;

const _packMemberOrigin = {
  _tag: "pack-member",
  member: { name: "review-tool" },
  pack: {
    key: { scope: "project", type: "pack", name: decodeExtensionNameSync("team-pack") },
  },
} as const satisfies MembershipOrigin<PlaceholderDeclared, PlaceholderPackMember>;

// PackMembershipRef.key.type is constrained to "pack"
const _packMembershipRefShape: PackMembershipRef = {
  key: { scope: "project", type: "pack", name: decodeExtensionNameSync("team-pack") },
};

// ---------------------------------------------------------------------------
// ExtensionStateReader: empty-shape contract with three readonly Effect cells
// ---------------------------------------------------------------------------

// Placeholder payload aliases representing what subject modules will plug in
// once they own their per-type declared/locked/observed types.
type DeclaredSkills = unknown;
type LockedSkills = unknown;
type ObservedSkills = unknown;

type SkillReader = ExtensionStateReader<DeclaredSkills, LockedSkills, ObservedSkills>;

// Spell out the cell signatures so a regression in the failure channel
// shape — `declared` SHALL fail with exactly `SettingsReadError`, `locked`
// SHALL fail with exactly `LockfileReadError` — trips a compile error here.
type _SkillDeclaredShape =
  SkillReader["declared"] extends Effect.Effect<Option.Option<DeclaredSkills>, SettingsReadError>
    ? true
    : false;
const _skillDeclaredShape = true as const satisfies _SkillDeclaredShape;

type _SkillDeclaredErrorChannelExact = [
  Exclude<Effect.Error<SkillReader["declared"]>, SettingsReadError>,
] extends [never]
  ? [Exclude<SettingsReadError, Effect.Error<SkillReader["declared"]>>] extends [never]
    ? true
    : false
  : false;
const _skillDeclaredErrorChannelExact = true as const satisfies _SkillDeclaredErrorChannelExact;

type _SkillLockedShape =
  SkillReader["locked"] extends Effect.Effect<Option.Option<LockedSkills>, LockfileReadError>
    ? true
    : false;
const _skillLockedShape = true as const satisfies _SkillLockedShape;

type _SkillLockedErrorChannelExact = [
  Exclude<Effect.Error<SkillReader["locked"]>, LockfileReadError>,
] extends [never]
  ? [Exclude<LockfileReadError, Effect.Error<SkillReader["locked"]>>] extends [never]
    ? true
    : false
  : false;
const _skillLockedErrorChannelExact = true as const satisfies _SkillLockedErrorChannelExact;

type _SkillObservedShape =
  SkillReader["observed"] extends Effect.Effect<ObservedSkills> ? true : false;
const _skillObservedShape = true as const satisfies _SkillObservedShape;

// Reference all locals so `noUnusedLocals` does not flag them.
export type _Refs = [
  typeof _projectScope,
  typeof _userScope,
  typeof _scopeNoExtra,
  typeof _scopeComplete,
  typeof _enabled,
  typeof _disabled,
  typeof _activationNoExtra,
  typeof _activationComplete,
  typeof _skillKey,
  typeof _packKey,
  typeof _directOrigin,
  typeof _packMemberOrigin,
  typeof _packMembershipRefShape,
  typeof _skillDeclaredShape,
  typeof _skillDeclaredErrorChannelExact,
  typeof _skillLockedShape,
  typeof _skillLockedErrorChannelExact,
  typeof _skillObservedShape,
];
