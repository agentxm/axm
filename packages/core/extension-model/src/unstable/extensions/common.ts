/**
 * Common schema definitions shared across AXM configuration files.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as EffectRecord from "effect/Record";
import * as Schema from "effect/Schema";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { RegistryEndpointFromString } from "./registry-endpoint.js";
import { HANDLE_PATTERN_SOURCE, HandleSchema } from "./handle.js";
import { parseLicenseExpression } from "./license.js";
import { CompanionPackageSchema } from "../package-urls/companion-package.js";
import { ExtensionMetadataSchema } from "./manifest-metadata.js";
import {
  VersionSchema,
  VersionRangeSchema,
  type VersionRange,
} from "../version-constraints/version-constraints.js";

/**
 * Author information for a manifest.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const AuthorSchema = Schema.Struct({
  name: Schema.String.pipe(Schema.annotateKey({ messageMissingKey: "author name is required" })),
  email: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
}).annotate({
  identifier: "Author",
  title: "Author",
  description: "A person credited as a creator or maintainer of this extension.",
});

/**
 * Author information in runtime/domain models.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface Author {
  readonly name: string;
  readonly email: Option.Option<string>;
  readonly url: Option.Option<string>;
}

/**
 * Convert a decoded manifest author to the domain model. Missing email and URL values become
 * None.
 *
 * @example
 * ```ts
 * import { toAuthor } from "@agentxm/extension-model/unstable/extensions/common";
 * toAuthor({ name: "Ada" });
 * ```
 */
export const toAuthor = (author: typeof AuthorSchema.Type): Author => ({
  name: author.name,
  email: Option.fromUndefinedOr(author.email),
  url: Option.fromUndefinedOr(author.url),
});

/**
 * Repository field for extension manifests. Accepts either a URL string
 * (or shorthand like `github:owner/repo`) or an npm-style object with
 * optional `type` and `directory` for monorepo subpaths.
 *
 * Matches the shape accepted by npm's `package.json` `repository` field.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const RepositorySchema = Schema.Union([
  Schema.String.annotate({
    examples: ["https://github.com/acme/code-review", "github:acme/code-review"],
    format: "uri-reference",
  }),
  Schema.Struct({
    type: Schema.optional(
      Schema.NonEmptyString.annotate({
        description: "Version control system (e.g., `git`).",
        examples: ["git"],
      }),
    ),
    url: Schema.NonEmptyString.pipe(
      Schema.annotateKey({ messageMissingKey: "repository url is required" }),
      Schema.annotate({
        description: "Repository URL.",
        examples: ["https://github.com/acme/code-review"],
        format: "uri",
      }),
    ),
    directory: Schema.optional(
      Schema.NonEmptyString.annotate({
        description: "Subdirectory within the repository, for monorepo publishers.",
        examples: ["packages/code-review"],
      }),
    ),
  }),
]).annotate({
  identifier: "Repository",
  title: "Repository",
  description:
    "Source repository for this extension. Accepts a URL string (or `host:owner/repo` shorthand) or an object with `type`, `url`, and optional `directory`.",
});

/**
 * Inferred type for {@link RepositorySchema}.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type Repository = Schema.Schema.Type<typeof RepositorySchema>;

/**
 * Bugs field for extension manifests. Accepts either a URL string or an
 * npm-style object with optional `url` and `email`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const BugsSchema = Schema.Union([
  Schema.String.annotate({
    examples: ["https://github.com/acme/code-review/issues"],
    format: "uri",
  }),
  Schema.Struct({
    url: Schema.optional(
      Schema.NonEmptyString.annotate({
        description: "Issue tracker URL.",
        examples: ["https://github.com/acme/code-review/issues"],
        format: "uri",
      }),
    ),
    email: Schema.optional(
      Schema.NonEmptyString.annotate({
        description: "Contact email for bug reports.",
        examples: ["bugs@acme.dev"],
        format: "email",
      }),
    ),
  }),
]).annotate({
  identifier: "Bugs",
  title: "Bugs",
  description:
    "Where to report bugs against this extension. Accepts a URL string or an object with optional `url` and `email`.",
});

/**
 * Inferred type for {@link BugsSchema}.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type Bugs = Schema.Schema.Type<typeof BugsSchema>;

/**
 * License field for extension manifests.
 *
 * Accepts valid SPDX license expressions plus the npm-compatible
 * `UNLICENSED` literal for proprietary code that grants no license.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const LicenseSchema = Schema.String.annotate({
  identifier: "License",
  title: "License",
  description: "SPDX license expression, or `UNLICENSED` for proprietary code.",
  examples: ["MIT", "Apache-2.0", "MIT OR Apache-2.0", "UNLICENSED"],
  format: "spdx-expression",
}).check(
  Schema.makeFilter((value) =>
    Result.isSuccess(parseLicenseExpression(value))
      ? true
      : "Expected a valid SPDX license expression or UNLICENSED",
  ),
);

/** How an extension type is distributed. All current types are registry-distributed. */
export type ExtensionDistribution = "registry";

/**
 * Where an extension type's installed artifacts live: in per-agent locations
 * AXM can collide with, in workspace-owned locations, or nowhere of its own
 * (container types like pack).
 */
export type ExtensionPlacement = "per-agent" | "workspace" | "container";

/** What a governing standard covers for a type, when one exists. */
export type StandardGoverns = "package-body" | "runtime-protocol" | "host-file";

/** Workspace-level capability a type participates in. */
export type WorkspaceCapabilityKey = "instructions";

/** Authority families an extension may be installed from. */
export const extensionSourceFamilies = [
  "git",
  "registry",
  "path",
  "workspace",
  "http",
  "package",
] as const;

export type ExtensionSourceFamily = (typeof extensionSourceFamilies)[number];

type ExtensionInstallability = {
  readonly [Family in ExtensionSourceFamily]: boolean;
};

/** One extension type's naming and capability-axis row. */
interface ExtensionTypeRow {
  readonly plural: string;
  readonly manifestFile: string;
  /** The published JSON Schema file for `manifestFile`, under `MANIFEST_SCHEMA_BASE_URL`. */
  readonly manifestSchemaFile: string;
  readonly label: string;
  readonly pluralLabel: string;
  readonly sentenceLabel: string;
  readonly pluralSentenceLabel: string;
  /**
   * What a workspace action addresses: the locally configured subject, which
   * `sentenceLabel` names only when the package and that subject are the same
   * thing. An MCP extension is the package; the workspace holds MCP
   * connections, including those defined inline.
   */
  readonly workspaceSentenceLabel: string;
  readonly pluralWorkspaceSentenceLabel: string;
  readonly sourceDirectory: "src" | null;
  readonly distribution: ExtensionDistribution;
  readonly placement: ExtensionPlacement;
  readonly governs: StandardGoverns | null;
  readonly installInputs: boolean;
  readonly installableFrom: ExtensionInstallability;
  readonly workspaceCapability: WorkspaceCapabilityKey | null;
}

/**
 * Single source of truth for extension type naming. Row order is the canonical
 * display order. Every other type-naming export in this module derives from
 * this table, so a new extension type is exactly one row here: a missing
 * column is TS2741, an excess column is TS2353, and every downstream
 * `satisfies Record<ExtensionType, _>` table fails until the new type is
 * decided everywhere.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const EXTENSION_TYPE_TABLE = {
  skill: {
    plural: "skills",
    manifestFile: "skill.json",
    manifestSchemaFile: "skill.schema.json",
    label: "Skill",
    pluralLabel: "Skills",
    sentenceLabel: "skill",
    pluralSentenceLabel: "skills",
    workspaceSentenceLabel: "skill",
    pluralWorkspaceSentenceLabel: "skills",
    sourceDirectory: "src",
    distribution: "registry",
    placement: "per-agent",
    governs: "package-body",
    installInputs: false,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: null,
  },
  "mcp-server": {
    plural: "mcps",
    manifestFile: "mcp.json",
    manifestSchemaFile: "mcp.schema.json",
    label: "MCP Extension",
    pluralLabel: "MCP Extensions",
    sentenceLabel: "MCP extension",
    pluralSentenceLabel: "MCP extensions",
    workspaceSentenceLabel: "MCP connection",
    pluralWorkspaceSentenceLabel: "MCP connections",
    sourceDirectory: null,
    distribution: "registry",
    placement: "per-agent",
    governs: "runtime-protocol",
    installInputs: true,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: null,
  },
  subagent: {
    plural: "subagents",
    manifestFile: "subagent.json",
    manifestSchemaFile: "subagent.schema.json",
    label: "Subagent",
    pluralLabel: "Subagents",
    sentenceLabel: "subagent",
    pluralSentenceLabel: "subagents",
    workspaceSentenceLabel: "subagent",
    pluralWorkspaceSentenceLabel: "subagents",
    sourceDirectory: "src",
    distribution: "registry",
    placement: "per-agent",
    governs: null,
    installInputs: false,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: null,
  },
  rule: {
    plural: "rules",
    manifestFile: "rule.json",
    manifestSchemaFile: "rule.schema.json",
    label: "Rule",
    pluralLabel: "Rules",
    sentenceLabel: "rule",
    pluralSentenceLabel: "rules",
    workspaceSentenceLabel: "rule",
    pluralWorkspaceSentenceLabel: "rules",
    sourceDirectory: "src",
    distribution: "registry",
    placement: "workspace",
    governs: "host-file",
    installInputs: false,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: "instructions",
  },
  hook: {
    plural: "hooks",
    manifestFile: "hook.json",
    manifestSchemaFile: "hook.schema.json",
    label: "Hook extension",
    pluralLabel: "Hook extensions",
    sentenceLabel: "hook extension",
    pluralSentenceLabel: "hook extensions",
    workspaceSentenceLabel: "hook extension",
    pluralWorkspaceSentenceLabel: "hook extensions",
    sourceDirectory: "src",
    distribution: "registry",
    placement: "per-agent",
    governs: null,
    installInputs: false,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: null,
  },
  knowledge: {
    plural: "knowledge",
    manifestFile: "knowledge.json",
    manifestSchemaFile: "knowledge.schema.json",
    label: "Knowledge",
    pluralLabel: "Knowledge",
    sentenceLabel: "knowledge bundle",
    pluralSentenceLabel: "knowledge bundles",
    workspaceSentenceLabel: "knowledge bundle",
    pluralWorkspaceSentenceLabel: "knowledge bundles",
    sourceDirectory: "src",
    distribution: "registry",
    placement: "workspace",
    governs: "package-body",
    installInputs: false,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: null,
  },
  pack: {
    plural: "packs",
    manifestFile: "pack.json",
    manifestSchemaFile: "pack.schema.json",
    label: "Pack",
    pluralLabel: "Packs",
    sentenceLabel: "pack",
    pluralSentenceLabel: "packs",
    workspaceSentenceLabel: "pack",
    pluralWorkspaceSentenceLabel: "packs",
    sourceDirectory: null,
    distribution: "registry",
    placement: "container",
    governs: null,
    installInputs: false,
    installableFrom: {
      git: true,
      registry: true,
      path: true,
      workspace: true,
      http: true,
      package: true,
    },
    workspaceCapability: null,
  },
} as const satisfies { readonly [key: string]: ExtensionTypeRow };

export type ExtensionType = keyof typeof EXTENSION_TYPE_TABLE;

export type ExtensionTypePlural = (typeof EXTENSION_TYPE_TABLE)[ExtensionType]["plural"];

export const extensionTypes: ReadonlyArray<ExtensionType> = EffectRecord.keys(EXTENSION_TYPE_TABLE);

// Row union carrying its own key, so the plural-keyed view can map back to the
// singular type id.
const tableRowsWithType = EffectRecord.map(EXTENSION_TYPE_TABLE, (row, type) => ({
  ...row,
  type,
}));
const tableByPlural = EffectRecord.mapKeys(tableRowsWithType, (_type, row) => row.plural);

export const extensionTypePluralSegments: ReadonlyArray<ExtensionTypePlural> =
  EffectRecord.keys(tableByPlural);

const extensionTypeSet = new Set<string>(extensionTypes);

/**
 * Narrow a string to a singular type ID. Reject missing values and unrecognized names.
 *
 * @example
 * ```ts
 * import { isExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
 * isExtensionType("mcp-server"); // true
 * ```
 */
export const isExtensionType = (value: string | undefined): value is ExtensionType =>
  value !== undefined && extensionTypeSet.has(value);

const extensionTypePluralSet = new Set<string>(extensionTypePluralSegments);

/**
 * Narrow a string to a plural route segment. Reject missing values and unrecognized segments.
 *
 * @example
 * ```ts
 * import { isExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
 * isExtensionTypePlural("mcps"); // true
 * ```
 */
export const isExtensionTypePlural = (value: string | undefined): value is ExtensionTypePlural =>
  value !== undefined && extensionTypePluralSet.has(value);

export const extensionTypeFromPlural: Readonly<Record<ExtensionTypePlural, ExtensionType>> =
  EffectRecord.map(tableByPlural, (row) => row.type);

export const extensionTypeToPlural: Readonly<Record<ExtensionType, ExtensionTypePlural>> =
  EffectRecord.map(EXTENSION_TYPE_TABLE, (row) => row.plural);

/**
 * Look up the singular type ID for a validated plural route segment.
 *
 * @example
 * ```ts
 * import { toExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
 * toExtensionType("mcps"); // "mcp-server"
 * ```
 */
export const toExtensionType = (segment: ExtensionTypePlural): ExtensionType =>
  extensionTypeFromPlural[segment];

/**
 * Get the plural route segment for a known type, preserving its literal spelling.
 *
 * @example
 * ```ts
 * import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
 * toExtensionTypePlural("mcp-server"); // "mcps"
 * ```
 */
export const toExtensionTypePlural = <Type extends ExtensionType>(
  type: Type,
): (typeof EXTENSION_TYPE_TABLE)[Type]["plural"] => EXTENSION_TYPE_TABLE[type].plural;

export const extensionTypeLabels: Readonly<Record<ExtensionType, string>> = EffectRecord.map(
  EXTENSION_TYPE_TABLE,
  (row) => row.label,
);

export const extensionTypePluralLabels: Readonly<Record<ExtensionTypePlural, string>> =
  EffectRecord.map(tableByPlural, (row) => row.pluralLabel);

/**
 * The manifest file name an extension of `type` declares at its package root.
 *
 * @example
 * ```ts
 * import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
 * manifestFilenameForType("mcp-server"); // "mcp.json"
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const manifestFilenameForType = <Type extends ExtensionType>(
  type: Type,
): (typeof EXTENSION_TYPE_TABLE)[Type]["manifestFile"] => EXTENSION_TYPE_TABLE[type].manifestFile;

/** Where AXM publishes every manifest JSON Schema. */
const MANIFEST_SCHEMA_BASE_URL = "https://axm.sh/schemas";

/**
 * The published JSON Schema URL a manifest of `type` names in `$schema`.
 *
 * @example
 * ```ts
 * import { manifestSchemaUrlForType } from "@agentxm/extension-model/unstable/extensions/common";
 * manifestSchemaUrlForType("mcp-server"); // "https://axm.sh/schemas/mcp.schema.json"
 * ```
 */
export const manifestSchemaUrlForType = <Type extends ExtensionType>(
  type: Type,
): `${typeof MANIFEST_SCHEMA_BASE_URL}/${(typeof EXTENSION_TYPE_TABLE)[Type]["manifestSchemaFile"]}` =>
  `${MANIFEST_SCHEMA_BASE_URL}/${EXTENSION_TYPE_TABLE[type].manifestSchemaFile}`;

/**
 * The extension type whose manifest file is named `fileName`, if any.
 * Unknown filenames return undefined.
 *
 * @example
 * ```ts
 * import { extensionTypeForManifestFilename } from "@agentxm/extension-model/unstable/extensions/common";
 * extensionTypeForManifestFilename("skill.json"); // "skill"
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const extensionTypeForManifestFilename = (fileName: string): ExtensionType | undefined =>
  extensionTypes.find((type) => EXTENSION_TYPE_TABLE[type].manifestFile === fileName);

export const extensionTypeSentenceLabels: Readonly<Record<ExtensionType, string>> =
  EffectRecord.map(EXTENSION_TYPE_TABLE, (row) => row.sentenceLabel);

export const extensionTypePluralSentenceLabels: Readonly<Record<ExtensionTypePlural, string>> =
  EffectRecord.map(tableByPlural, (row) => row.pluralSentenceLabel);

/** The noun a workspace action uses for its subject, owned by the type table. */
export const workspaceSubjectNoun = (type: ExtensionType) => ({
  singular: EXTENSION_TYPE_TABLE[type].workspaceSentenceLabel,
  plural: EXTENSION_TYPE_TABLE[type].pluralWorkspaceSentenceLabel,
});

const EXTENSION_TYPE_PLURAL_PATTERN_SOURCE = extensionTypePluralSegments.join("|");

/**
 * Plural extension-type segments that may appear as dependency keys —
 * everything except `packs`. Packs cannot depend on other packs.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type NonPackExtensionTypePlural = Exclude<ExtensionTypePlural, "packs">;

export const nonPackExtensionTypePluralSegments: ReadonlyArray<NonPackExtensionTypePlural> =
  extensionTypePluralSegments.filter(
    (segment): segment is NonPackExtensionTypePlural => segment !== "packs",
  );

const NON_PACK_EXTENSION_TYPE_PLURAL_PATTERN_SOURCE = nonPackExtensionTypePluralSegments.join("|");

// ---------------------------------------------------------------------------
// Axis-derived type unions and arrays
// ---------------------------------------------------------------------------

type ExtensionTypeRows = typeof EXTENSION_TYPE_TABLE;

/**
 * Extension types whose table row matches an axis value. Derived, never
 * hand-written: an axis change on a row updates every union below, and the
 * exact-membership pins in extension-type-table.type-test.ts fail compile in
 * both directions if a union gains or loses a member.
 */
type TypesWhere<Axis extends keyof ExtensionTypeRow, Value> = {
  [Key in ExtensionType]: ExtensionTypeRows[Key][Axis] extends Value ? Key : never;
}[ExtensionType];

/** Extension types materialized into agent-owned locations. */
export type PerAgentType = TypesWhere<"placement", "per-agent">;

/** Extension types materialized into workspace-owned locations. */
export type WorkspaceType = TypesWhere<"placement", "workspace">;

/** Extension types that coordinate other extensions instead of projecting directly. */
export type ContainerType = TypesWhere<"placement", "container">;

/** Registry-distributed non-container extension types. */
export type RegistryType = PerAgentType | WorkspaceType;

/** Extension types whose installs accept user-provided inputs. */
export type InputType = TypesWhere<"installInputs", true>;

/** Extension types installable from one source family. */
export type InstallableFrom<Family extends ExtensionSourceFamily> = {
  [Type in ExtensionType]: true extends ExtensionTypeRows[Type]["installableFrom"][Family]
    ? Type
    : never;
}[ExtensionType];

/** Extension types whose governing standard covers the package body. */
export type BodyGovernedType = TypesWhere<"governs", "package-body">;

/**
 * Extension types a standard governs at all. The agent catalog records a
 * standards-compliance grade for exactly these, so the grade is never
 * hand-applied per capability schema.
 */
export type SpecTrackedType = TypesWhere<"governs", StandardGoverns>;

/**
 * Extension types that double as a workspace-level capability toggle. These
 * carry workspace configuration of their own, so surfaces that split extension
 * management from workspace management group them with the workspace.
 */
export type WorkspaceCapabilityType = TypesWhere<"workspaceCapability", WorkspaceCapabilityKey>;

export const PER_AGENT_EXTENSION_TYPES: ReadonlyArray<PerAgentType> = extensionTypes.filter(
  (type): type is PerAgentType => EXTENSION_TYPE_TABLE[type].placement === "per-agent",
);

export const WORKSPACE_EXTENSION_TYPES: ReadonlyArray<WorkspaceType> = extensionTypes.filter(
  (type): type is WorkspaceType => EXTENSION_TYPE_TABLE[type].placement === "workspace",
);

export const CONTAINER_EXTENSION_TYPES: ReadonlyArray<ContainerType> = extensionTypes.filter(
  (type): type is ContainerType => EXTENSION_TYPE_TABLE[type].placement === "container",
);

export const REGISTRY_EXTENSION_TYPES: ReadonlyArray<RegistryType> = extensionTypes.filter(
  (type): type is RegistryType => EXTENSION_TYPE_TABLE[type].placement !== "container",
);

export const INPUT_EXTENSION_TYPES: ReadonlyArray<InputType> = extensionTypes.filter(
  (type): type is InputType => EXTENSION_TYPE_TABLE[type].installInputs,
);

/** Installability policy, total over every extension type and source family. */
export const INSTALLABLE_FROM_BY_TYPE = EffectRecord.map(
  EXTENSION_TYPE_TABLE,
  (row) => row.installableFrom,
);

/**
 * List types admitted by one source family in display order. An empty list means none are
 * installable.
 *
 * @example
 * ```ts
 * import { extensionTypesInstallableFrom } from "@agentxm/extension-model/unstable/extensions/common";
 * extensionTypesInstallableFrom("registry");
 * ```
 */
export const extensionTypesInstallableFrom = <Family extends ExtensionSourceFamily>(
  family: Family,
): ReadonlyArray<InstallableFrom<Family>> =>
  extensionTypes.filter(
    (type): type is InstallableFrom<Family> => INSTALLABLE_FROM_BY_TYPE[type][family],
  );

/**
 * Narrow a type to one admitted by the named source family.
 *
 * @example
 * ```ts
 * import { isInstallableFrom } from "@agentxm/extension-model/unstable/extensions/common";
 * isInstallableFrom("skill", "git");
 * ```
 */
export const isInstallableFrom = <Family extends ExtensionSourceFamily>(
  type: ExtensionType,
  family: Family,
): type is InstallableFrom<Family> => INSTALLABLE_FROM_BY_TYPE[type][family];

export const BODY_GOVERNED_EXTENSION_TYPES: ReadonlyArray<BodyGovernedType> = extensionTypes.filter(
  (type): type is BodyGovernedType => EXTENSION_TYPE_TABLE[type].governs === "package-body",
);

export const SPEC_TRACKED_EXTENSION_TYPES: ReadonlyArray<SpecTrackedType> = extensionTypes.filter(
  (type): type is SpecTrackedType => EXTENSION_TYPE_TABLE[type].governs !== null,
);

/** Longest extension name the canonical grammar admits. */
export const EXTENSION_NAME_MAX_LENGTH = 64;
const EXTENSION_NAME_PATTERN_SOURCE = "[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?";

const INVALID_EXTENSION_NAME_MESSAGE = `Expected a valid extension name: max ${EXTENSION_NAME_MAX_LENGTH} characters, lowercase letters, numbers, and hyphens only, and not starting or ending with a hyphen (e.g., my-skill)`;

const makeExtensionNameSchema = () =>
  Schema.NonEmptyString.pipe(
    Schema.check(
      Schema.isPattern(EXTENSION_NAME_PATTERN, { message: INVALID_EXTENSION_NAME_MESSAGE }),
    ),
    Schema.annotate({
      identifier: "ExtensionName",
      title: "Extension Name",
      description:
        "The name of an extension — lowercase letters, numbers, and hyphens (e.g. my-skill).",
      examples: ["my-skill", "code-review", "prettier"],
      message: INVALID_EXTENSION_NAME_MESSAGE,
    }),
    Schema.brand("ExtensionName"),
  );

/**
 * Fully qualified name regex: `@<handle>/<type>/<name>` where handle and name
 * use the canonical handle, plural extension type, and extension name grammar.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const FQN_PATTERN = new RegExp(
  `^(${HANDLE_PATTERN_SOURCE})\\/(${EXTENSION_TYPE_PLURAL_PATTERN_SOURCE})\\/(${EXTENSION_NAME_PATTERN_SOURCE})$`,
  "u",
);

/**
 * Fully qualified name regex restricted to non-pack extension types. Matches
 * `@<handle>/<type>/<name>` where `<type>` is any plural extension type other
 * than `packs`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const NON_PACK_FQN_PATTERN = new RegExp(
  `^(${HANDLE_PATTERN_SOURCE})\\/(${NON_PACK_EXTENSION_TYPE_PLURAL_PATTERN_SOURCE})\\/(${EXTENSION_NAME_PATTERN_SOURCE})$`,
  "u",
);

/**
 * Fully qualified name regex restricted to the pack extension type. Matches
 * `@<handle>/packs/<name>`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PACK_FQN_PATTERN = new RegExp(
  `^(${HANDLE_PATTERN_SOURCE})\\/packs\\/(${EXTENSION_NAME_PATTERN_SOURCE})$`,
  "u",
);

const EXTENSION_SPEC_PATTERN = new RegExp(
  `^(${HANDLE_PATTERN_SOURCE})\\/(${EXTENSION_TYPE_PLURAL_PATTERN_SOURCE})\\/(${EXTENSION_NAME_PATTERN_SOURCE})(?:@.+)?$`,
  "u",
);

const PACK_SPEC_PATTERN = new RegExp(
  `^(${HANDLE_PATTERN_SOURCE})\\/packs\\/(${EXTENSION_NAME_PATTERN_SOURCE})(?:@.+)?$`,
  "u",
);

/**
 * Canonical extension short name regex.
 */
export const EXTENSION_NAME_PATTERN = new RegExp(
  `^${EXTENSION_NAME_PATTERN_SOURCE}(?![\\s\\S])`,
  "u",
);

/**
 * Canonical extension short name schema shared by generic extension surfaces.
 */
export const ExtensionNameSchema = makeExtensionNameSchema();

export type ExtensionName = Schema.Schema.Type<typeof ExtensionNameSchema>;

/**
 * Decode a canonical short name. Throws for invalid or overlong names, including uppercase
 * letters and leading or trailing hyphens.
 *
 * @example
 * ```ts
 * import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions/common";
 * decodeExtensionNameSync("code-review");
 * ```
 */
export const decodeExtensionNameSync = Schema.decodeUnknownSync(ExtensionNameSchema);

/**
 * Extension type enumeration.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const ExtensionTypeSchema = Schema.Literals(extensionTypes).annotate({
  identifier: "ExtensionType",
  title: "Extension Type",
  description:
    "What kind of extension this is: skill, mcp-server, subagent, rule, hook, knowledge, or pack.",
});

/**
 * Plural extension-type segment enumeration used by route/FQN surfaces.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const ExtensionTypePluralSchema = Schema.Literals(extensionTypePluralSegments).annotate({
  identifier: "ExtensionTypePlural",
  title: "Extension Type (Plural)",
  description:
    "Plural form of the extension type used in URLs and identifiers (e.g. skills, hooks, packs).",
});

/**
 * Structured FQN parts schema composed from the canonical handle, type, and name schemas.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const ExtensionFqnPartsSchema = Schema.Struct({
  owner: HandleSchema,
  type: ExtensionTypeSchema,
  name: ExtensionNameSchema,
}).annotate({
  identifier: "ExtensionFqnParts",
  title: "Extension FQN Parts",
  description: "The parts of a full extension identifier like @my-org/skills/code-review.",
});

/**
 * Inferred type for parsed FQN parts.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type ExtensionFqnParts = Schema.Schema.Type<typeof ExtensionFqnPartsSchema>;

const decodeExtensionFqnParts = Schema.decodeUnknownResult(ExtensionFqnPartsSchema);

/**
 * Parse a fully qualified name string into validated structured parts.
 * Return undefined for an invalid name or a reference with a version suffix.
 *
 * @example
 * ```ts
 * import { parseExtensionFqnParts } from "@agentxm/extension-model/unstable/extensions/common";
 * parseExtensionFqnParts("@acme/skills/review");
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const parseExtensionFqnParts = (input: string): ExtensionFqnParts | undefined => {
  const parts = input.split("/");
  if (parts.length !== 3) {
    return undefined;
  }

  const [owner, typeSegment, name] = parts;
  if (owner === undefined || typeSegment === undefined || name === undefined) {
    return undefined;
  }

  if (!isExtensionTypePlural(typeSegment)) {
    return undefined;
  }

  const type = toExtensionType(typeSegment);
  const result = decodeExtensionFqnParts({ owner, type, name });
  return Result.isSuccess(result) ? result.success : undefined;
};

/**
 * A reference split into the name it identifies and the constraint appended
 * to it. The constraint is everything after the first `@` that follows the
 * last `/`, because the owner segment also starts with `@`; a trailing `@`
 * yields an empty constraint for the caller to reject.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface SplitExtensionReference {
  readonly name: string;
  readonly constraint: string | undefined;
}

/**
 * Split `@owner/<plural>/name[@constraint]` into its name and constraint.
 * This is the one place the separator between a name and its constraint is
 * decided.
 * No validation is performed. An omitted constraint remains undefined.
 *
 * @example
 * ```ts
 * import { splitExtensionReference } from "@agentxm/extension-model/unstable/extensions/common";
 * splitExtensionReference("@acme/skills/review@^1.0.0");
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const splitExtensionReference = (input: string): SplitExtensionReference => {
  const lastSlash = input.lastIndexOf("/");
  const constraintAt = lastSlash > 0 ? input.indexOf("@", lastSlash + 1) : -1;
  return constraintAt > 0
    ? { name: input.slice(0, constraintAt), constraint: input.slice(constraintAt + 1) }
    : { name: input, constraint: undefined };
};

/**
 * Parse an extension spec string (with optional version constraint) into parts.
 * Strips the version constraint suffix and returns the validated FQN parts.
 * Return undefined for an invalid name. Use ExtensionSpecSchema to validate the constraint
 * itself.
 *
 * @example
 * ```ts
 * import { parseExtensionSpecParts } from "@agentxm/extension-model/unstable/extensions/common";
 * parseExtensionSpecParts("@acme/skills/review@^1.0.0");
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const parseExtensionSpecParts = (input: string): ExtensionFqnParts | undefined =>
  parseExtensionFqnParts(splitExtensionReference(input).name);

const INVALID_EXTENSION_FQN_MESSAGE =
  "Expected fully qualified name in @handle/(skills|mcps|subagents|rules|hooks|knowledge|packs)/name form";

/**
 * Fully qualified name string schema validated against the composed handle,
 * type, and name patterns. Annotated so JSON Schema generation surfaces a
 * `pattern` and a top-level `ExtensionFqn` definition that `Schema.Record`
 * keys can reference via `propertyNames`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const ExtensionFqnSchema = Schema.String.pipe(
  Schema.check(Schema.isPattern(FQN_PATTERN, { message: INVALID_EXTENSION_FQN_MESSAGE })),
  Schema.annotate({
    identifier: "ExtensionFqn",
    title: "Extension FQN",
    description: "Canonical extension identifier in @owner/<type>s/<name> form.",
    examples: ["@acme/skills/code-review", "@my-org/rules/typescript"],
    message: INVALID_EXTENSION_FQN_MESSAGE,
  }),
);

/**
 * Inferred type for ExtensionFqn schema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type ExtensionFqn = Schema.Schema.Type<typeof ExtensionFqnSchema>;

const INVALID_NON_PACK_EXTENSION_FQN_MESSAGE =
  "Expected fully qualified name in @handle/(skills|mcps|subagents|rules|hooks|knowledge)/name form (packs are not allowed)";

/**
 * Fully qualified name string schema restricted to non-pack extension types.
 * Used wherever pack-typed FQNs are not permitted, like the keys of a pack
 * manifest's `dependencies` map.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const NonPackExtensionFqnSchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(NON_PACK_FQN_PATTERN, { message: INVALID_NON_PACK_EXTENSION_FQN_MESSAGE }),
  ),
  Schema.annotate({
    identifier: "NonPackExtensionFqn",
    title: "Non-Pack Extension FQN",
    description:
      "Extension identifier restricted to non-pack types (skills, mcps, subagents, rules, hooks, knowledge).",
    examples: ["@acme/skills/code-review", "@my-org/rules/typescript"],
    message: INVALID_NON_PACK_EXTENSION_FQN_MESSAGE,
  }),
);

/**
 * Inferred type for NonPackExtensionFqn schema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type NonPackExtensionFqn = Schema.Schema.Type<typeof NonPackExtensionFqnSchema>;

const INVALID_PACK_FQN_MESSAGE = "Expected fully qualified pack name in @handle/packs/name form";

/**
 * Fully qualified name string schema restricted to the pack extension type.
 * Used wherever only pack-typed FQNs are permitted, like the items of a
 * non-pack manifest's `recommendedPacks` list.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PackFqnSchema = Schema.String.pipe(
  Schema.check(Schema.isPattern(PACK_FQN_PATTERN, { message: INVALID_PACK_FQN_MESSAGE })),
  Schema.annotate({
    identifier: "PackFqn",
    title: "Pack FQN",
    description: "Pack identifier in @owner/packs/<name> form.",
    examples: ["@acme/packs/typescript", "@my-org/packs/web"],
    message: INVALID_PACK_FQN_MESSAGE,
  }),
);

/**
 * Inferred type for PackFqn schema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type PackFqn = Schema.Schema.Type<typeof PackFqnSchema>;

/** The constraint issue of a split reference, or none when it has none or it is valid. */
const constraintIssue = (constraint: string | undefined): string | undefined => {
  if (constraint === undefined) return undefined;
  const constraintResult = Schema.decodeUnknownResult(VersionRangeSchema)(constraint);
  return Result.isFailure(constraintResult)
    ? `Expected valid version constraint after @, got: ${constraint}`
    : undefined;
};

/**
 * Extension spec — fully qualified extension name with an optional version
 * constraint suffix. Accepts `@owner/type/name` or `@owner/type/name@constraint`
 * where the FQN portion validates through ExtensionFqnSchema and the optional
 * constraint validates as a semver VersionRange.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const ExtensionSpecSchema = Schema.NonEmptyString.pipe(
  Schema.check(
    Schema.makeFilter((value: string) => {
      const { name, constraint } = splitExtensionReference(value);
      if (parseExtensionFqnParts(name) === undefined) {
        return `Expected extension spec in @handle/type/name[@constraint] form, got: ${value}`;
      }
      return constraintIssue(constraint);
    }),
  ),
  Schema.check(
    Schema.isPattern(EXTENSION_SPEC_PATTERN, {
      message: "Expected extension spec in @handle/type/name[@constraint] form",
    }),
  ),
  Schema.annotate({
    identifier: "ExtensionSpec",
    title: "Extension Spec",
    description: "Extension reference with an optional version constraint suffix.",
    examples: ["@acme/skills/code-review", "@acme/skills/code-review@^1.0.0"],
  }),
  Schema.brand("ExtensionSpec"),
);

/**
 * Inferred type for ExtensionSpec schema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type ExtensionSpec = Schema.Schema.Type<typeof ExtensionSpecSchema>;

/**
 * Pack spec — fully qualified pack name with an optional version constraint
 * suffix. Accepts `@owner/packs/name` or `@owner/packs/name@constraint` where
 * the FQN portion validates through PackFqnSchema and the optional constraint
 * validates as a semver VersionRange.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PackSpecSchema = Schema.NonEmptyString.pipe(
  Schema.check(
    Schema.makeFilter((value: string) => {
      const { name, constraint } = splitExtensionReference(value);
      if (!PACK_FQN_PATTERN.test(name)) {
        return `Expected pack spec in @handle/packs/name[@constraint] form, got: ${value}`;
      }
      return constraintIssue(constraint);
    }),
  ),
  Schema.check(
    Schema.isPattern(PACK_SPEC_PATTERN, {
      message: "Expected pack spec in @handle/packs/name[@constraint] form",
    }),
  ),
  Schema.annotate({
    identifier: "PackSpec",
    title: "Pack Spec",
    description: "Pack reference with an optional version constraint suffix.",
    examples: ["@acme/packs/typescript", "@acme/packs/typescript@^1.0.0"],
  }),
  Schema.brand("PackSpec"),
);

/**
 * Inferred type for PackSpec schema.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type PackSpec = Schema.Schema.Type<typeof PackSpecSchema>;

/**
 * Map of fully-qualified extension names to semver constraints.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const ExtensionDependencyConstraintMapSchema = Schema.Record(
  Schema.String,
  VersionRangeSchema,
).check(Schema.isPropertyNames(ExtensionFqnSchema));

/**
 * Inferred type for extension dependency constraint maps.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type ExtensionDependencyConstraintMap = Schema.Schema.Type<
  typeof ExtensionDependencyConstraintMapSchema
>;

/**
 * Map of non-pack fully-qualified extension names to semver constraints.
 * Used for pack manifest `dependencies`, which cannot include other packs.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const NonPackExtensionDependencyConstraintMapSchema = Schema.Record(
  Schema.String,
  VersionRangeSchema,
)
  .check(Schema.isPropertyNames(NonPackExtensionFqnSchema))
  .annotate({
    description:
      "Map of fully-qualified non-pack extension names to version ranges. Packs cannot depend on other packs.",
  });

/**
 * Inferred type for non-pack extension dependency constraint maps.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type NonPackExtensionDependencyConstraintMap = Schema.Schema.Type<
  typeof NonPackExtensionDependencyConstraintMapSchema
>;

/**
 * An explicit Registry source for one Pack member.
 *
 * Pack manifests intentionally carry the Registry URL rather than a configured
 * source name so the declaration remains self-describing when shared.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PackMemberRegistrySourceSchema = Schema.Struct({
  type: Schema.Literal("registry"),
  url: RegistryEndpointFromString,
}).annotate({
  identifier: "PackMemberRegistrySource",
  description: "A self-describing Registry locator for one Pack member.",
});

/** @experimental This API is unstable and may change without notice. */
export type PackMemberRegistrySource = Schema.Schema.Type<typeof PackMemberRegistrySourceSchema>;

/**
 * A Pack member constraint either inherits the Pack's source or names an
 * explicit Registry source. Other locator families are deliberately absent.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PackMemberConstraintSchema = Schema.Union([
  VersionRangeSchema,
  Schema.Struct({
    source: PackMemberRegistrySourceSchema,
    versionRange: VersionRangeSchema,
  }).annotate({ identifier: "ExplicitRegistryPackMemberConstraint" }),
]).annotate({
  identifier: "PackMemberConstraint",
  description:
    "A version range that inherits the Pack source, or an explicit Registry locator and range.",
});

/** @experimental This API is unstable and may change without notice. */
export type PackMemberConstraint = Schema.Schema.Type<typeof PackMemberConstraintSchema>;

/**
 * Read the required semver range from either a shorthand or a source-qualified Pack
 * dependency.
 *
 * @example
 * ```ts
 * import * as Schema from "effect/Schema";
 * import { packMemberVersionRange, PackMemberConstraintSchema } from "@agentxm/extension-model/unstable/extensions/common";
 * const member = Schema.decodeUnknownSync(PackMemberConstraintSchema)("^1.0.0");
 * packMemberVersionRange(member);
 * ```
 */
export const packMemberVersionRange = (constraint: PackMemberConstraint): VersionRange =>
  typeof constraint === "string" ? constraint : constraint.versionRange;

/**
 * Read the explicit Registry source, or undefined when the dependency inherits the Pack
 * source.
 *
 * @example
 * ```ts
 * import * as Schema from "effect/Schema";
 * import { packMemberRegistrySource, PackMemberConstraintSchema } from "@agentxm/extension-model/unstable/extensions/common";
 * const member = Schema.decodeUnknownSync(PackMemberConstraintSchema)("^1.0.0");
 * packMemberRegistrySource(member);
 * ```
 */
export const packMemberRegistrySource = (
  constraint: PackMemberConstraint,
): PackMemberRegistrySource | undefined =>
  typeof constraint === "string" ? undefined : constraint.source;

/**
 * Map of non-Pack extension identities to source-aware Pack member constraints.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PackMemberConstraintMapSchema = Schema.Record(
  Schema.String,
  PackMemberConstraintSchema,
)
  .check(Schema.isPropertyNames(NonPackExtensionFqnSchema))
  .annotate({
    description:
      "Map of fully-qualified non-Pack extension names to inherited ranges or explicit Registry locators. Packs cannot depend on other Packs.",
  });

/** @experimental This API is unstable and may change without notice. */
export type PackMemberConstraintMap = Schema.Schema.Type<typeof PackMemberConstraintMapSchema>;

export const ExtensionVisibilitySchema = Schema.Literals(["public", "private"] as const).annotate({
  identifier: "ExtensionVisibility",
  title: "Extension Visibility",
  description: "Whole-Extension Registry visibility applied to every published version.",
});

/** @experimental This API is unstable and may change without notice. */
export type ExtensionVisibility = Schema.Schema.Type<typeof ExtensionVisibilitySchema>;

const PublicationPatternSchema = Schema.NonEmptyString.check(
  Schema.isPattern(/^[^\r\n]+$/, { message: "Expected one Git-style pattern per array entry" }),
);

/**
 * Publish-time packaging options.
 *
 * Declared in the manifest rather than in workspace settings so the policy
 * travels with the package: whoever publishes a checkout produces the same
 * archive. Omitted inclusion inherits repository ignore policy; explicit
 * inclusion declares a self-contained distribution boundary.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const PublishOptionsSchema = Schema.Struct({
  visibility: Schema.optional(
    ExtensionVisibilitySchema.annotate({
      description:
        "Intended whole-Extension Registry visibility. Establishes new Extensions and must match established Extensions.",
    }),
  ),
  include: Schema.optional(
    Schema.Array(PublicationPatternSchema).annotate({
      description:
        'Ordered, case-sensitive Git-style package-path allowlist. Omission uses repository .gitignore patterns; an explicit array bypasses Git ignores. [] selects only the required manifest, ["**"] selects all permitted content. Positive rules include and ! rules remove paths. This affects only Registry distribution.',
      examples: [["/src/", "/dist/", "/README.md", "/CHANGELOG.md"], ["**"]],
    }),
  ),
  exclude: Schema.optional(
    Schema.Array(PublicationPatternSchema).annotate({
      description:
        "Ordered, case-sensitive Git-style exclusions applied after default or explicit inclusion. ! restores a path unless a parent remains excluded. [] adds no exclusions. Excluding the required manifest is an error. Installation, import, fork, and projection are unchanged.",
      examples: [[], ["*.test.ts", "*.map"]],
    }),
  ),
}).annotate({
  identifier: "PublishOptions",
  title: "Publish Options",
  description: "Publication policy and archive options for this extension.",
});

/** @experimental This API is unstable and may change without notice. */
export type PublishOptions = Schema.Schema.Type<typeof PublishOptionsSchema>;

/**
 * Common base fields shared across manifest types.
 * Type-specific manifests provide their own `type` and `name` fields explicitly.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const CommonManifestBaseFields = {
  publish: Schema.optional(PublishOptionsSchema),
  metadata: Schema.optional(ExtensionMetadataSchema),
  owner: HandleSchema.pipe(Schema.annotateKey({ messageMissingKey: "owner is required" })),
  version: VersionSchema.pipe(Schema.annotateKey({ messageMissingKey: "version is required" })),
  description: Schema.optional(
    Schema.String.annotate({
      description:
        "Short, registry-facing summary of this extension shown in listings and search results.",
    }),
  ),
  keywords: Schema.optional(
    Schema.Array(Schema.NonEmptyString).annotate({
      examples: [["lint", "typescript", "review"]],
    }),
  ),
  repository: Schema.optional(RepositorySchema),
  homepage: Schema.optional(
    Schema.String.annotate({
      examples: ["https://acme.dev/code-review"],
      format: "uri",
    }),
  ),
  license: Schema.optional(LicenseSchema),
  bugs: Schema.optional(BugsSchema),
  authors: Schema.optional(Schema.Array(AuthorSchema)),
  packages: Schema.optional(
    Schema.Array(CompanionPackageSchema).pipe(
      Schema.annotate({
        description:
          "External ecosystem packages this extension is designed to work with, declared as identity Package URLs with optional VERS compatibility ranges.",
      }),
    ),
  ),
};

/**
 * Fields shared across non-pack extension manifests. These describe how an
 * extension relates to packs.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const NonPackManifestFields = {
  enhances: Schema.optional(
    Schema.Array(
      Schema.NonEmptyString.pipe(
        Schema.check(
          Schema.isPattern(
            /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?::[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)?$/u,
            {
              message:
                "Expected a lowercase kebab-case capability key with an optional :grade suffix.",
            },
          ),
        ),
      ),
    )
      .pipe(Schema.check(Schema.isUnique()))
      .annotate({
        description:
          "Soft capability enhancements used by the source. These never block installation.",
      }),
  ),
  requires: Schema.optional(
    Schema.Array(
      Schema.NonEmptyString.pipe(
        Schema.check(
          Schema.isPattern(
            /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?::[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)?$/u,
            {
              message:
                "Expected a lowercase kebab-case capability key with an optional :grade suffix.",
            },
          ),
        ),
      ),
    )
      .pipe(Schema.check(Schema.isUnique()))
      .annotate({
        description: "Hard capabilities without which the extension cannot operate.",
      }),
  ),
  fallback: Schema.optional(
    Schema.Literals(["auto", "none"]).annotate({
      description:
        "Whether AXM may apply platform-provided capability fallbacks. Defaults to auto.",
      default: "auto",
    }),
  ),
  recommendedPacks: Schema.optional(
    Schema.Array(PackSpecSchema).pipe(
      Schema.annotate({
        description:
          "Pack recommendations and same-pack composition metadata. Entries do not install or guarantee the pack or its members.",
      }),
    ),
  ),
  standalone: Schema.optional(
    Schema.Boolean.pipe(
      Schema.annotate({
        description:
          "False means the extension requires sibling extensions that are direct members of a pack named in recommendedPacks, resolved by extension identity rather than by path; it does not create dependencies.",
        default: true,
      }),
    ),
  ),
};
