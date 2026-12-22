import { PackageUrlSchema } from "../packaging/package-url.js";
import { PackageTypeSchema } from "../packaging/package-type.js";
/**
 * Core types for source parsing and identification.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { ExtensionName, ExtensionType } from "../extensions/common.js";
import type { Handle } from "../extensions/handle.js";
import type { RegistryEndpoint } from "../extensions/registry-endpoint.js";

// -----------------------------------------------------------------------------
// Source Type Schema
// -----------------------------------------------------------------------------

/**
 * Source type discriminator for extension origins.
 *
 * - `"git"` - Generic git repository source
 * - `"http"` - HTTPS archive, Skill document, or discovery index
 * - `"registry"` - Package registry source
 * - `"local"` - Local filesystem path source
 * - `"inline"` - Inline workspace configuration
 * - `"workspace"` - Intrinsic source in the selected scope's managed extension tree
 *
 * @experimental
 */
export const SourceTypeSchema = Schema.Literals([
  "package",
  "git",
  "http",
  "registry",
  "local",
  "inline",
  "workspace",
]).annotate({
  identifier: "SourceType",
  title: "Source Type",
  description: "Source type discriminator: package, git, registry, local, inline, or workspace.",
});

/**
 * Inferred type for SourceTypeSchema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type SourceType = Schema.Schema.Type<typeof SourceTypeSchema>;

// -----------------------------------------------------------------------------
// Ref Type Schema
// -----------------------------------------------------------------------------

/**
 * Ref type discriminator for extension ref hosting categories.
 *
 * - `"git-hosted"` - Git-based sources, including the built-in forges
 * - `"http"` - A resolved HTTPS artifact
 * - `"registry"` - Package registry source
 * - `"local"` - Local filesystem path source
 * - `"workspace"` - Intrinsic managed workspace package
 *
 * @experimental This API is unstable and may change without notice.
 */
export const RefTypeSchema = Schema.Literals([
  "package",
  "git-hosted",
  "http",
  "registry",
  "local",
  "workspace",
]).annotate({
  identifier: "RefType",
  title: "Ref Type",
  description: "Ref type category: git-hosted, registry, local, or workspace.",
});

/**
 * Inferred type for RefTypeSchema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type RefType = Schema.Schema.Type<typeof RefTypeSchema>;

const noTraversalSegmentMessage = "Expected subpath without '..' traversal segments";

/** Full immutable Git object IDs; width identifies the repository object format. */
export const GitSha1ObjectIdSchema = Schema.String.check(
  Schema.isPattern(/^[0-9a-f]{40}(?![\s\S])/u),
).annotate({ identifier: "GitSha1ObjectId" });
export const GitSha256ObjectIdSchema = Schema.String.check(
  Schema.isPattern(/^[0-9a-f]{64}(?![\s\S])/u),
).annotate({ identifier: "GitSha256ObjectId" });
export const GitObjectIdSchema = Schema.Union([GitSha1ObjectIdSchema, GitSha256ObjectIdSchema]);

export const SourceRefSchema = Schema.NonEmptyString;

export const SourceNamespaceSchema = Schema.NonEmptyString.pipe(
  Schema.check(
    Schema.makeFilter((value: string) =>
      value.split("/").some((segment) => segment.length === 0 || segment === "..")
        ? "Expected non-empty namespace path segments without '..' traversal"
        : undefined,
    ),
  ),
).annotate({
  identifier: "SourceNamespace",
  title: "Source Namespace",
  description:
    "A non-empty repository namespace path. GitLab subgroup paths may contain slash-separated segments.",
});

export const SourceSubPathSchema = Schema.NonEmptyString.pipe(
  Schema.check(
    Schema.isPattern(
      /^(?!\.\.(?:\/|(?![\s\S])))[^/]+(?:\/(?!\.\.(?:\/|(?![\s\S])))[^/]+)*(?![\s\S])/u,
      {
        message: noTraversalSegmentMessage,
      },
    ),
  ),
).annotate({
  identifier: "SourceSubPath",
  title: "Source Subpath",
  description: "A non-empty repository subpath without empty or '..' traversal segments.",
});

// =============================================================================
// Source Domain Model (source-host-domain-modeling)
// =============================================================================

// -----------------------------------------------------------------------------
// SourceHost — how to reach a source
// -----------------------------------------------------------------------------

/** Self-describing — the git URL lives in SourceParams. @experimental */
export interface GitSourceHost {
  readonly type: "git";
}

/**
 * Registry source host with its canonical endpoint.
 * @experimental
 */
export interface RegistrySourceHost {
  readonly type: "registry";
  readonly name: string;
  readonly location: RegistryEndpoint;
}

/** Self-describing — the filesystem path lives in SourceParams. @experimental */
export interface LocalSourceHost {
  readonly type: "local";
}

/** Self-describing — inline transport details live in SourceParams. @experimental */
export interface InlineSourceHost {
  readonly type: "inline";
}

/** Intrinsic managed-tree source whose scope is bound by its settings document. @experimental */
export interface WorkspaceSourceHost {
  readonly type: "workspace";
}

/** @experimental */
export interface HttpSourceHost {
  readonly type: "http";
}

export type SourceHost =
  | { readonly type: "package" }
  | HttpSourceHost
  | GitSourceHost
  | RegistrySourceHost
  | LocalSourceHost
  | InlineSourceHost
  | WorkspaceSourceHost;

// -----------------------------------------------------------------------------
// SourceParams — coordinates within a source
// -----------------------------------------------------------------------------

/** @experimental */
export interface GitSourceParams {
  readonly type: "git";
  readonly url: URL;
  readonly ref: Option.Option<string>;
  readonly subPath: Option.Option<string>;
}

/** @experimental */
export interface RegistrySourceParams {
  readonly type: "registry";
  readonly sourceName?: string | undefined;
  readonly owner: Option.Option<Handle>;
}

/** @experimental */
export interface LocalSourceParams {
  readonly type: "local";
  readonly path: string;
}

/** @experimental */
export interface InlineSourceParams {
  readonly type: "inline";
  readonly command: Option.Option<string>;
  readonly args: ReadonlyArray<string>;
  readonly url: Option.Option<string>;
  readonly headers: Readonly<Record<string, string>>;
}

/** @experimental */
export interface WorkspaceSourceParams {
  readonly type: "workspace";
  readonly owner: Handle;
  readonly extensionType: ExtensionType;
  readonly name: ExtensionName;
}

/** @experimental */
export interface HttpSourceParams {
  readonly type: "http";
  readonly url: URL;
  readonly kind: "skill-md" | "archive" | "index";
  readonly entry?: string;
}
export type HttpSource = HttpSourceHost & HttpSourceParams;

export type SourceParams =
  | PackageSource
  | HttpSourceParams
  | GitSourceParams
  | RegistrySourceParams
  | LocalSourceParams
  | InlineSourceParams
  | WorkspaceSourceParams;

// -----------------------------------------------------------------------------
// Source — SourceHost & SourceParams
// -----------------------------------------------------------------------------

/** @experimental */
export type InlineSource = InlineSourceHost & InlineSourceParams;
/** @experimental */
export type GitSource = GitSourceHost & GitSourceParams;
/** @experimental */
export type RegistrySource = RegistrySourceHost & RegistrySourceParams;
/** @experimental */
export type LocalSource = LocalSourceHost & LocalSourceParams;
/** @experimental */
export type WorkspaceSource = WorkspaceSourceHost & WorkspaceSourceParams;
/** @experimental */
export type Source =
  PackageSource | HttpSource | GitSource | RegistrySource | LocalSource | WorkspaceSource;

// -----------------------------------------------------------------------------
// Convenience Unions
// -----------------------------------------------------------------------------

/** All git-based sources. Hosted-provider syntax expands to this source. @experimental */
export type GitBasedSource = GitSource;

/** Sources that require host configuration from settings. @experimental */
export type ConfiguredSourceHost = RegistrySourceHost;

/** Sources that are self-describing (no settings config needed). @experimental */
export type SelfDescribingSourceHost = GitSourceHost | LocalSourceHost | HttpSourceHost;

/** Logical paths are never URL-decoded, glob-expanded or resolved as host paths. */
export const PackageKeySchema = Schema.String.check(
  Schema.isPattern(
    /^(?!\.{1,2}(?:\/|$))(?!.*\/\.{1,2}(?:\/|$))(?!.*[.](?:\/|$))[\p{L}\p{N}@_+.~-]+(?:\/[\p{L}\p{N}@_+.~-]+)*(?![\s\S])/u,
  ),
);
export const PackageResourcePathSchema = Schema.Union([Schema.Literal("."), PackageKeySchema]);
export const isPackageKey = Schema.is(PackageKeySchema);
export const isPackageResourcePath = Schema.is(PackageResourcePathSchema);

export interface PackageSource {
  readonly type: "package";
  readonly ecosystem: string;
  readonly key: string;
  readonly path: string;
  /** Unversioned canonical PURL bound when intent is accepted. */
  readonly identity?: string;
}
export type BoundPackageSource = PackageSource & {
  readonly identity: string;
  readonly ecosystem: typeof PackageTypeSchema.Type;
};
export const canonicalPackageUrl = Schema.encodeSync(PackageUrlSchema);
export const softwareIdentity = (value: string) => {
  const result = Schema.decodeUnknownOption(PackageUrlSchema)(value);
  if (Option.isNone(result) || canonicalPackageUrl(result.value) !== value) return undefined;
  const { version, ...base } = result.value;
  return { identity: canonicalPackageUrl(base), version, ecosystem: base.type };
};

export const parsePackageSource = (input: string): PackageSource | undefined => {
  const match = /^package:([^/]+)\/(.+?)\/\/(\S+)(?: (pkg:\S+))?(?![\s\S])/u.exec(input);
  if (!match) return undefined;
  const [, ecosystem, key, path, identity] = match;
  if (
    !Schema.is(PackageTypeSchema)(ecosystem) ||
    !isPackageKey(key) ||
    !isPackageResourcePath(path)
  )
    return undefined;
  if (
    identity !== undefined &&
    (softwareIdentity(identity)?.identity !== identity ||
      softwareIdentity(identity)?.ecosystem !== ecosystem)
  )
    return undefined;
  return { type: "package", ecosystem, key, path, ...(identity === undefined ? {} : { identity }) };
};
