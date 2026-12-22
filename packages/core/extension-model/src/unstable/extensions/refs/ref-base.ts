/**
 * Base types for extension references.
 *
 * Defines the foundational type hierarchy used by all extension types.
 * Each sibling module combines these details with its own manifest fields.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type { ExtensionName, ExtensionType, ExtensionVisibility } from "../common.js";
import type * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type * as Record from "effect/Record";
import type { RefType, Source } from "../../sources/types.js";
import type { PackMemberConstraintMap } from "../common.js";
import type { Version } from "../../version-constraints/version-constraints.js";
import type { Handle } from "../handle.js";
import type { PackageUrlParts } from "../../packaging/package-url.js";
import type { WorkspaceScope } from "../../workspace-scope.js";
import type { SourceHash } from "../../sources/source-hash.js";
import type { DeprecationView } from "../deprecation.js";
import type { ArchivalView } from "../archival.js";
import type { HttpArtifactSnapshot } from "../../sources/http-artifact.js";

/** Source-format metadata is kept outside the untouched package payload. */
const DistributionPathSchema = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((value: string) =>
      value.length === 0 ||
      value.includes("\\") ||
      value.startsWith("/") ||
      /^[A-Za-z]:/u.test(value) ||
      value.split("/").some((segment) => segment === ".." || segment.length === 0)
        ? "Expected a contained package-relative path"
        : undefined,
    ),
  ),
);
export const DistributionDescriptorSchema = Schema.Struct({
  format: Schema.Literals(["claude", "codex", "cursor"]),
  packageRoot: DistributionPathSchema,
  componentPath: DistributionPathSchema,
  manifestPath: Schema.optionalKey(DistributionPathSchema),
  marketplace: Schema.optionalKey(
    Schema.Struct({ path: DistributionPathSchema, name: Schema.String }),
  ),
});
export type DistributionDescriptor = typeof DistributionDescriptorSchema.Type;

// -----------------------------------------------------------------------------
// Ref Detail Interfaces
// -----------------------------------------------------------------------------

/** Ref details for git-hosted sources (GitHub, GitLab, Bitbucket, AzureRepos, Git). @experimental */
export interface GitHostedRefDetails {
  /** Publisher identity declared by the resolved manifest. */
  readonly owner: Handle;
  /** Extension name declared by the resolved manifest. */
  readonly name: ExtensionName;
  /** file:// URL to cloned directory */
  readonly location: string;
  /** Repository-relative directory selected for this extension */
  readonly sourcePath?: string;
  readonly distribution?: DistributionDescriptor;
  /** Git tree SHA for integrity verification */
  readonly gitTreeSha: string;
  /** Immutable commit checked out while resolving this ref. */
  readonly gitCommitSha: string;
  /** The source acquired this package from another publisher and does not offer it as its own. */
  readonly heldBySource?: true;
}

/** Accepted HTTP artifact coordinates shared by manifest-backed packages. */
export interface HttpRefDetails {
  readonly owner: Handle;
  readonly name: ExtensionName;
  readonly location: string;
  readonly sourcePath: string;
  readonly distribution?: DistributionDescriptor;
  readonly snapshot: HttpArtifactSnapshot;
  readonly portable: boolean;
  readonly heldBySource?: true;
}

/** Ref details for registry sources. @experimental */
export interface RegistryRefDetails {
  /** Current invocation resolution evidence. Never reconstructed from accepted state. */
  readonly visibility?: ExtensionVisibility;
  /** Registry owner that owns the published extension */
  readonly owner: Handle;
  /** Immutable registry publisher epoch. */
  readonly publisherBindingId: string;
  /**
   * Registry package name — the identifier used for registry operations (fetch, version resolution).
   * This may differ from the extension-specific display name (e.g., skill.name, pack.name,
   * server.name) which is the user-facing name parsed from the extension's manifest.
   */
  readonly name: ExtensionName;
  /** Resolved semver version */
  readonly version: Version;
  /** SRI integrity string in `sha512-<base64>` format. None for synthetic refs from publish. */
  readonly integrity: Option.Option<string>;
  /** Package URLs this extension is designed to work with, from registry metadata. Empty when absent. */
  readonly packages: ReadonlyArray<PackageUrlParts>;
  /** Structured Registry lifecycle evidence captured at resolution time. */
  readonly deprecation?: DeprecationView;
  /** Registry archival state captured at resolution time. */
  readonly archival?: ArchivalView;
  /** Lifecycle notices that must be shown before an exact historical install. */
  readonly lifecycleWarnings?: ReadonlyArray<string>;
}

/** Ref details for local filesystem sources. @experimental */
export interface LocalRefDetails {
  /** Publisher identity declared by the resolved manifest. */
  readonly owner: Handle;
  /** Extension name declared by the resolved manifest. */
  readonly name: ExtensionName;
  /** file:// URL to local directory */
  readonly location: string;
  /** Workspace-relative selected package directory when known. */
  readonly sourcePath?: string;
  /** Selected member relative to the supplied source directory, before workspace normalization. */
  readonly sourceRelativePath?: string;
  readonly distribution?: DistributionDescriptor;
  /** The source acquired this package from another publisher and does not offer it as its own. */
  readonly heldBySource?: true;
}

/** Ref details for intrinsic workspace sources. @experimental */
export interface WorkspaceRefDetails {
  /** Owner declared by the workspace locator and manifest. */
  readonly owner: Handle;
  /** Package name declared by the workspace locator and manifest. */
  readonly name: ExtensionName;
  /** Manifest version; workspace locators never carry a version constraint. */
  readonly version: Version;
  /** Scope whose settings document declares the workspace source. */
  readonly scope: WorkspaceScope;
  /** Runtime-only canonical package location. Never persisted in the lockfile. */
  readonly location: string;
  /** Deterministic hash of the authoritative workspace package content. */
  readonly sourceHash: SourceHash;
}

// -----------------------------------------------------------------------------
// Layer 1: ExtensionRefBase — universal base for all extension refs
// -----------------------------------------------------------------------------

/** @experimental */
export interface ExtensionRefBase<
  TExtensionType extends ExtensionType,
  TRefType extends RefType,
  TSource extends Source,
> {
  readonly type: TExtensionType;
  readonly refType: TRefType;
  readonly source: TSource;
}

// -----------------------------------------------------------------------------
// Layer 2: Per-extension-type bases (add extension-specific metadata)
// -----------------------------------------------------------------------------

/** @experimental */
export type SkillExtensionRefBase<
  TRefType extends RefType,
  TSource extends Source,
> = ExtensionRefBase<"skill", TRefType, TSource> & {
  readonly skill: {
    readonly name: ExtensionName;
    readonly description: Option.Option<string>;
    readonly displayName?: string;
    readonly metadata: Option.Option<Record.ReadonlyRecord<string, unknown>>;
  };
};

/** @experimental */
export type McpServerExtensionRefBase<
  TRefType extends RefType,
  TSource extends Source,
> = ExtensionRefBase<"mcp-server", TRefType, TSource> & {
  readonly server: {
    readonly name: ExtensionName;
    /** What the package's manifest says it is for, where discovery read one. */
    readonly description?: string;
  };
};

/** @experimental */
export type SubagentExtensionRefBase<
  TRefType extends RefType,
  TSource extends Source,
> = ExtensionRefBase<"subagent", TRefType, TSource> & {
  readonly subagent: {
    readonly name: ExtensionName;
    readonly description: Option.Option<string>;
  };
};

/** @experimental */
export type PackRefBase<TRefType extends RefType, TSource extends Source> = ExtensionRefBase<
  "pack",
  TRefType,
  TSource
> & {
  readonly owner: Handle;
  readonly version: Version;
  readonly pack: {
    readonly name: ExtensionName;
    /** What the package's manifest says it is for, where discovery read one. */
    readonly description?: string;
    readonly dependencies: PackMemberConstraintMap;
  };
};

/** Exact software release and verified payload. Runtime staging is scoped. */
export interface PackageRefDetails {
  readonly owner: Handle;
  readonly name: ExtensionName;
  readonly location: string;
  readonly sourcePath: string;
  readonly distribution?: DistributionDescriptor;
  readonly portable: boolean;
  readonly snapshot: { readonly purl: string };
  readonly componentVersion?: Version;
  readonly reopened?: true;
  readonly observedTree?: string;
  readonly payload?: { readonly bytes: number; readonly entries: number };
}
