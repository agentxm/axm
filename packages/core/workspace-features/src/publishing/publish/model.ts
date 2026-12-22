/**
 * The publish candidate: what a workspace offers a Registry, how a selection
 * narrows it, and what each selected extension must satisfy before it can be
 * uploaded.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type { RegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as semver from "semver";

import {
  ExtensionMetadataSchema,
  ExtensionNameSchema,
  ExtensionTypeSchema,
  HandleSchema,
  PackMemberConstraintMapSchema,
  PublishOptionsSchema,
  decodeExtensionNameSync,
  extensionTypeToPlural,
  extensionTypes,
  formatFqn,
  parseFqn,
  parseSourceQualifiedRegistrySourcePatternParts,
  type PackMemberConstraintMap,
  type ExtensionName,
  type Handle,
  parseExtensionFqnParts,
} from "@agentxm/extension-model/unstable/extensions";
import {
  MCP_SERVER_EXAMPLE_NAMESPACE,
  McpServerManifestSchema,
} from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import { CompanionPackageSchema } from "@agentxm/extension-model/unstable/package-urls";
import {
  KNOWLEDGE_SOURCE_DIR,
  KnowledgeManifestSchema,
} from "@agentxm/extension-model/unstable/knowledge";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import type { SourceType } from "@agentxm/extension-model/unstable/sources/types";
import type { ExtensionVisibility } from "@agentxm/extension-model/unstable/extensions/common";
import { VersionSchema, type Version } from "@agentxm/extension-model/unstable/version-constraints";
import {
  checkForbiddenSourceEntries,
  enforceArchiveSizeLimit,
  normalizePublishInput,
  readManifestJsonSyntax,
  type ValidatedArchive,
} from "@agentxm/extension-content";
import type { ExtensionIndex } from "@agentxm/registry-protocol/unstable/registry/schema";
import { parseChangelogEntries } from "@agentxm/extension-content/changelog";
import {
  collectKnowledgeBundleEntries,
  inspectKnowledgeEntries,
} from "@agentxm/extension-content/knowledge";
import { RegistryContext } from "@agentxm/registry-client";
import {
  SettingsReader,
  acceptedCanonicalObservationCapturing,
  settingsEntries,
} from "@agentxm/workspace-kernel/workspace-state";

import { prepareZipArchive, type ArchivePlan } from "../archive.js";
import { publishArchiveOptions } from "../publish-selection.js";
import { runPublishLintGate } from "../lint-gate.js";
import { nonMonotonicVersionConflict } from "../preflight.js";
import { isPublishableType, type PublishableType } from "../publishable-types.js";
import type { PublishSourceAssessment } from "../source-state.js";
import type { ResolvedPublishPreview } from "../authorization.js";
import {
  expandGlobs,
  isGlobPattern,
} from "@agentxm/extension-model/unstable/extensions/name-patterns";
import type { PublishResult, PublishSelectionDecision } from "./result.js";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { publishRefused } from "../errors.js";

/**
 * Extension types that may be selected for publication.
 */
export const selectableTypes: ReadonlyArray<PublishableType> =
  extensionTypes.filter(isPublishableType);

/** Whether the run publishes everything authored or an explicit selection. */
type PublishSelectionMode = PublishResult["selection"]["mode"];

interface ValidationDetail {
  readonly recover?: string;
  readonly cmd?: string;
  readonly suggestions?: ReadonlyArray<{
    readonly description: string;
    readonly cmd?: string;
    readonly url?: string;
  }>;
  readonly cause?: unknown;
}

const validation = (detail: string, over?: ValidationDetail) =>
  publishRefused({ category: "validation", detail, ...over });

const CandidateManifestSchema = Schema.Struct({
  owner: HandleSchema,
  type: ExtensionTypeSchema,
  name: ExtensionNameSchema,
  version: VersionSchema,
  packages: Schema.optional(Schema.Array(CompanionPackageSchema)),
  dependencies: Schema.optional(PackMemberConstraintMapSchema),
  publish: Schema.optional(PublishOptionsSchema),
  metadata: Schema.optional(ExtensionMetadataSchema),
});

export interface CatalogEntry {
  readonly type: PublishableType;
  readonly name: string;
  readonly source: string;
  readonly distribute: boolean;
}

export interface SelectedEntry extends CatalogEntry {
  readonly owner: Handle;
  readonly fqn: string;
  readonly sourceType: SourceType;
  readonly authored: boolean;
  /** Explicit existing-format publication does not confer workspace authorship. */
  readonly existingDirectoryVersion?: Version;
  readonly sourcePublicationOptions?: Schema.Schema.Type<typeof PublishOptionsSchema>;
  readonly includedDependency?: true;
  readonly includedBy?: ReadonlyArray<string>;
  readonly extensionDir?: string;
  /** Manifest version, when the identity came from a manifest on disk. */
  readonly declaredVersion?: string;
  /** Pack dependency map, when the identity came from a pack manifest on disk. */
  readonly declaredDependencies?: PackMemberConstraintMap;
  readonly skipReason?: "not_authored" | "not_publishable";
}

/** The manifest facts every selected version carries, uploaded or not. */
interface CandidateVersion extends SelectedEntry {
  readonly type: PublishableType;
  readonly name: ExtensionName;
  readonly extensionDir: string;
  readonly version: Version;
  readonly dependencies?: PackMemberConstraintMap;
  readonly publishVisibility?: ExtensionVisibility;
  readonly extensionExists: boolean;
  readonly publishPreview?: ResolvedPublishPreview;
}

/**
 * A selected version the Registry already has. Its presence settles it: no
 * local content is linted, archived, or compared.
 */
interface ExistingVersionCandidate extends CandidateVersion {
  readonly action: "skip";
  /** The visibility the Registry reported for the extension when presence was read. */
  readonly existingVisibility?: ExtensionVisibility;
}

/** A selected version absent from the Registry, prepared for upload. */
export interface UploadCandidate extends CandidateVersion {
  readonly action: "publish";
  readonly manifestJson: unknown;
  readonly packages?: ReadonlyArray<Schema.Schema.Type<typeof CompanionPackageSchema>>;
  readonly publishOptions?: Schema.Schema.Type<typeof PublishOptionsSchema>;
  readonly fileSelection: import("@agentxm/workspace-kernel/acquisition").ResolvedFileSelection;
  readonly policyFingerprint: string;
  readonly archive: ValidatedArchive;
  readonly archiveSha256Hex: string;
  readonly archivePlan: ArchivePlan;
  readonly integrity: string;
  readonly backfill: boolean;
  readonly sourceAssessment?: PublishSourceAssessment;
}

export type PublishCandidate = ExistingVersionCandidate | UploadCandidate;

/**
 * A preparation failure whose reason the result document reports verbatim,
 * separate from the generic candidate-invalid case.
 */
export interface PublishPreparationFailure {
  readonly _tag: "PublishPreparationFailure";
  readonly reason: "not_authored";
  readonly failure: OperationRefused;
}

const preparationFailure = (
  reason: PublishPreparationFailure["reason"],
  failure: OperationRefused,
): PublishPreparationFailure => ({ _tag: "PublishPreparationFailure", reason, failure });

export interface TargetRegistry {
  readonly name: string;
  readonly endpoint: RegistryEndpoint;
}

/** The inputs one publish invocation supplies. */
export interface PublishRequest {
  readonly from?: string;
  readonly extensionVersion?: string;
  readonly fileInclude?: ReadonlyArray<string>;
  readonly fileExclude?: ReadonlyArray<string>;
  readonly selectors: ReadonlyArray<string>;
  readonly owners: ReadonlyArray<string>;
  readonly types: ReadonlyArray<PublishableType>;
  readonly excludes: ReadonlyArray<string>;
  readonly registry: Option.Option<string>;
  readonly backfill: boolean;
  readonly acceptWarnings: boolean;
  readonly preview: boolean;
  readonly scope: "project" | "user";
  readonly visibility: Option.Option<ExtensionVisibility>;
  readonly includeDependencies: boolean;
  /** No terminal is available to confirm or to guide human verification. */
  readonly unattended: boolean;
}

const entrySource = (entry: unknown): string | undefined => {
  if (typeof entry === "string") return entry;
  if (typeof entry !== "object" || entry === null || !("source" in entry)) return undefined;
  return typeof entry.source === "string" ? entry.source : undefined;
};

const entryDistribution = (entry: unknown): boolean =>
  typeof entry !== "object" ||
  entry === null ||
  !("distribute" in entry) ||
  entry.distribute !== false;

/** Every configured extension of a publishable type, with its source string. */
export const catalogEntries = Effect.fn("Publish.catalogEntries")(function* () {
  const settings = yield* SettingsReader;
  // One document observation keeps all seven publishable types consistent.
  const snapshot = yield* settings.settings;

  const group = (type: PublishableType, entries: Readonly<Record<string, unknown>>) =>
    Object.entries(entries).flatMap(([name, entry]) => {
      const source = entrySource(entry);
      return source === undefined
        ? []
        : [{ type, name, source, distribute: entryDistribution(entry) } satisfies CatalogEntry];
    });

  return [
    ...group("skill", settingsEntries.skill.entries(snapshot)),
    ...group("mcp-server", settingsEntries["mcp-server"].entries(snapshot)),
    ...group("subagent", settingsEntries.subagent.entries(snapshot)),
    ...group("rule", settingsEntries.rule.entries(snapshot)),
    ...group("hook", settingsEntries.hook.entries(snapshot)),
    ...group("knowledge", settingsEntries.knowledge.entries(snapshot)),
    ...group("pack", settingsEntries.pack.entries(snapshot)),
  ].sort((left, right) => {
    const typeOrder = extensionTypes.indexOf(left.type) - extensionTypes.indexOf(right.type);
    return typeOrder === 0 ? left.name.localeCompare(right.name) : typeOrder;
  });
});

const sourceType = (source: string): SourceType => {
  if (isWorkspaceSourceLocator(source)) return "workspace";
  if (
    source.startsWith("github:") ||
    source.startsWith("gitlab:") ||
    source.startsWith("bitbucket:") ||
    source.startsWith("azurerepos:")
  ) {
    return "git";
  }
  if (source.startsWith("git:")) return "git";
  if (source.startsWith("file:") || source.startsWith("./") || source.startsWith("../")) {
    return "local";
  }
  if (source.startsWith("inline:")) return "inline";
  return "registry";
};

const identityFromSource = (entry: CatalogEntry): SelectedEntry | undefined => {
  const parsed = parseSourceQualifiedRegistrySourcePatternParts(entry.source);
  if (
    parsed === undefined ||
    parsed.name === undefined ||
    parsed.type !== extensionTypeToPlural[entry.type]
  ) {
    return undefined;
  }
  return {
    ...entry,
    owner: parsed.owner,
    fqn: `${parsed.owner}/${parsed.type}/${parsed.name}`,
    sourceType: sourceType(entry.source),
    authored: false,
  };
};

/**
 * Resolve a configured entry's published identity: from a Registry-qualified
 * source string, else from the manifest of the managed package on disk.
 */
const identityFromManagedPackage = Effect.fn("Publish.identityFromManagedPackage")(function* (
  entry: CatalogEntry,
) {
  // The canonical observation is the one judge of where the package sits
  // and, for an authored package, whether its manifest is this workspace's.
  // It hands over the manifest text it read, so the identity is decoded from
  // that text rather than from a second read.
  const { observed: accepted, manifest: captured } = yield* acceptedCanonicalObservationCapturing({
    type: entry.type,
    name: entry.name,
  });
  const extensionDir = Option.getOrUndefined(
    Option.flatMap(accepted, ({ observation }) => Option.fromUndefinedOr(observation.path)),
  );
  const parsedIdentity = identityFromSource(entry);
  if (parsedIdentity !== undefined) {
    return extensionDir === undefined ? parsedIdentity : { ...parsedIdentity, extensionDir };
  }
  if (Option.isNone(accepted) || extensionDir === undefined) return undefined;

  const desiredIdentity = accepted.value.desired.identity;
  const authored = desiredIdentity.authority === "workspace";
  // A declared authored extension whose manifest names another owner, type,
  // or name is not this workspace's extension: nothing publishes it as such.
  if (authored && accepted.value.observation.status === "wrong-origin") return undefined;
  const authoredIdentity =
    desiredIdentity.authority === "workspace"
      ? parseExtensionFqnParts(desiredIdentity.fqn)
      : undefined;
  if (authored && authoredIdentity === undefined) return undefined;

  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifestPath = path.join(extensionDir, manifestFilenameForType(entry.type));
  const observedText = Option.filter(captured, (read) => read.path === manifestPath);
  const raw = Option.isSome(observedText)
    ? Option.some(observedText.value.text)
    : yield* fs.readFileString(manifestPath).pipe(Effect.option);
  if (Option.isNone(raw)) return undefined;
  const manifest = yield* readManifestJsonSyntax(raw.value, manifestPath).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(CandidateManifestSchema)),
    Effect.option,
  );
  if (
    Option.isNone(manifest) ||
    manifest.value.type !== entry.type ||
    manifest.value.name !== entry.name
  ) {
    return undefined;
  }
  const identity = authoredIdentity ?? manifest.value;
  return {
    ...entry,
    owner: identity.owner,
    fqn: formatFqn(identity),
    sourceType: sourceType(entry.source),
    authored,
    extensionDir,
    declaredVersion: manifest.value.version,
    ...(manifest.value.dependencies === undefined
      ? {}
      : { declaredDependencies: manifest.value.dependencies }),
  } satisfies SelectedEntry;
});

const parseRootSelector = (selector: string) => {
  if (selector.startsWith("@")) {
    if (isGlobPattern(selector)) {
      const [owner, plural, name, extra] = selector.split("/");
      const supportedPlural = selectableTypes.some(
        (candidate) => extensionTypeToPlural[candidate] === plural,
      );
      if (
        owner === undefined ||
        plural === undefined ||
        name === undefined ||
        extra !== undefined ||
        !supportedPlural
      ) {
        return Effect.fail(validation(`Unsupported publish selector: ${selector}`));
      }
      return Effect.succeed({ plural, name });
    }
    return Effect.fromResult(
      Result.mapError(parseFqn(selector), (cause) =>
        validation(`Invalid fully qualified name: ${selector}`, { cause }),
      ),
    );
  }
  const [plural, name, extra] = selector.split("/");
  if (plural === undefined || name === undefined || extra !== undefined) {
    return Effect.fail(
      validation(`Root publish selector "${selector}" is ambiguous`, {
        recover: "Use @owner/<plural-type>/name or <plural-type>/name.",
      }),
    );
  }
  const type = selectableTypes.find((candidate) => extensionTypeToPlural[candidate] === plural);
  if (type === undefined) {
    return Effect.fail(validation(`Unsupported publish selector: ${selector}`));
  }
  return Effect.succeed({ type, name });
};

const matchesSelector = (entry: SelectedEntry, selector: string): boolean => {
  const typeName = `${extensionTypeToPlural[entry.type]}/${entry.name}`;
  const candidates = [entry.fqn, typeName];
  return isGlobPattern(selector)
    ? expandGlobs([selector], candidates).length > 0
    : candidates.includes(selector);
};

export interface PublishSelection {
  readonly mode: PublishSelectionMode;
  readonly decisions: ReadonlyArray<PublishSelectionDecision>;
  readonly entries: ReadonlyArray<SelectedEntry>;
  /** Every identity the catalog resolved, selected or not. */
  readonly identities: ReadonlyArray<SelectedEntry>;
}

export const selectEntries = Effect.fn("Publish.selectEntries")(function* (
  catalog: ReadonlyArray<CatalogEntry>,
  args: PublishRequest,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const hasFilters = args.owners.length > 0 || args.types.length > 0 || args.excludes.length > 0;
  if (args.from === undefined && (args.fileInclude !== undefined || args.fileExclude !== undefined))
    return yield* publishRefused({
      category: "usage",
      detail: "--include-path and --exclude-path require --path",
    });
  if (args.from !== undefined || args.extensionVersion !== undefined) {
    const selector = args.selectors[0];
    if (
      args.from === undefined ||
      args.extensionVersion === undefined ||
      args.selectors.length !== 1 ||
      selector === undefined ||
      hasFilters ||
      args.includeDependencies
    ) {
      return yield* publishRefused({
        category: "usage",
        detail:
          "Existing-directory publication requires one skill FQN, --path, and --extension-version; selection filters and dependency expansion are not applicable.",
      });
    }
    if (!path.isAbsolute(args.from))
      return yield* validation("Existing publication source must be an absolute directory path.");
    const identity = yield* Effect.fromResult(
      Result.mapError(parseFqn(selector), (cause) =>
        validation("Existing-directory publication requires a fully qualified skill name.", {
          cause,
        }),
      ),
    );
    if (identity.type !== "skill")
      return yield* validation(
        "Existing-directory publication currently requires a skill directory containing SKILL.md.",
      );
    const version = yield* Schema.decodeUnknownEffect(VersionSchema)(args.extensionVersion).pipe(
      Effect.mapError((cause) =>
        validation("--extension-version must be an exact extension version.", { cause }),
      ),
    );
    const selected: SelectedEntry = {
      type: "skill",
      name: identity.name,
      owner: identity.owner,
      fqn: formatFqn(identity),
      source: args.from,
      sourceType: "local",
      authored: false,
      distribute: true,
      extensionDir: args.from,
      existingDirectoryVersion: version,
      sourcePublicationOptions: {
        ...(args.fileInclude === undefined ? {} : { include: args.fileInclude }),
        ...(args.fileExclude === undefined ? {} : { exclude: args.fileExclude }),
      },
      declaredVersion: version,
    };
    return {
      mode: "explicit",
      identities: [selected],
      entries: [selected],
      decisions: [
        {
          id: selected.fqn,
          selector,
          target: identity,
          origin: "explicit-selector",
          disposition: "included",
          reason: "selected",
          referencedBy: [],
        },
      ],
    } satisfies PublishSelection;
  }
  if (args.selectors.length > 0 && hasFilters) {
    return yield* publishRefused({
      category: "usage",
      detail: "Selection filters cannot be combined with explicit selectors",
    });
  }
  const resolvedIdentities = yield* Effect.forEach(
    catalog,
    (entry) => identityFromManagedPackage(entry),
    { concurrency: 8 },
  );
  const identities: Array<SelectedEntry> = [];
  for (const identity of resolvedIdentities) {
    if (identity !== undefined) identities.push(identity);
  }
  let selected: ReadonlyArray<SelectedEntry>;
  let mode: PublishSelectionMode;

  if (args.selectors.length > 0) {
    for (const selector of args.selectors) {
      yield* parseRootSelector(selector);
    }
    selected = identities
      .filter((entry) => args.selectors.some((selector) => matchesSelector(entry, selector)))
      .map((entry) => (entry.authored ? entry : { ...entry, skipReason: "not_authored" }));
    mode = "explicit";
  } else {
    selected = identities.filter((entry) => entry.authored && entry.distribute);
    mode = "authored";
    if (args.owners.length > 0) {
      selected = selected.filter((entry) => args.owners.includes(entry.owner));
    }
    if (args.types.length > 0) {
      selected = selected.filter((entry) => args.types.includes(entry.type));
    }
    if (args.excludes.length > 0) {
      selected = selected.filter(
        (entry) => !args.excludes.some((selector) => matchesSelector(entry, selector)),
      );
    }
  }

  if (args.includeDependencies) {
    const selectedPacks = selected.filter((entry) => entry.type === "pack");
    for (const pack of selectedPacks) {
      // The pack's location is the one the canonical observation established;
      // nothing here guesses a second one.
      const packDir = pack.extensionDir;
      if (packDir === undefined) {
        return yield* validation(`Cannot read dependencies for ${pack.fqn}`);
      }
      // An identity settled from the pack's manifest already decoded its
      // dependencies with this schema; only a source-derived identity reads it.
      const dependencies =
        pack.declaredVersion !== undefined
          ? pack.declaredDependencies
          : yield* Effect.gen(function* () {
              const manifestPath = path.join(packDir, manifestFilenameForType("pack"));
              const raw = yield* fs
                .readFileString(manifestPath)
                .pipe(
                  Effect.mapError((cause) =>
                    validation(`Cannot read dependencies for ${pack.fqn}`, { cause }),
                  ),
                );
              const json = yield* readManifestJsonSyntax(raw, manifestPath).pipe(
                Effect.mapError((cause) =>
                  validation(`Invalid pack manifest for ${pack.fqn}`, { cause }),
                ),
              );
              const manifest = yield* Schema.decodeUnknownEffect(CandidateManifestSchema)(
                json,
              ).pipe(
                Effect.mapError((cause) =>
                  validation(`Invalid pack manifest for ${pack.fqn}`, { cause }),
                ),
              );
              return manifest.dependencies;
            });
      for (const dependencyFqn of Object.keys(dependencies ?? {})) {
        const dependency = identities.find((entry) => entry.fqn === dependencyFqn);
        if (dependency === undefined) {
          const parsed = yield* Effect.fromResult(
            Result.mapError(parseFqn(dependencyFqn), (cause) =>
              validation(`Invalid fully qualified name: ${dependencyFqn}`, { cause }),
            ),
          );
          selected = [
            ...selected,
            {
              type: parsed.type,
              name: parsed.name,
              source: dependencyFqn,
              distribute: true,
              owner: parsed.owner,
              fqn: dependencyFqn,
              sourceType: "registry",
              authored: false,
              includedDependency: true,
              includedBy: [pack.fqn],
              skipReason: "not_publishable",
            },
          ];
          continue;
        }
        selected = [
          ...selected,
          dependency.authored
            ? { ...dependency, includedDependency: true, includedBy: [pack.fqn] }
            : {
                ...dependency,
                includedDependency: true,
                includedBy: [pack.fqn],
                skipReason: "not_authored",
              },
        ];
      }
    }
  }

  const unique = new Map<string, SelectedEntry>();
  for (const entry of selected) {
    const key = `${entry.type}:${entry.owner}:${entry.name}`;
    const existing = unique.get(key);
    unique.set(
      key,
      existing === undefined
        ? entry
        : {
            ...existing,
            ...entry,
            includedBy: [...new Set([...(existing.includedBy ?? []), ...(entry.includedBy ?? [])])],
          },
    );
  }
  const entries = [...unique.values()];
  const selectedByFqn = new Map(entries.map((entry) => [entry.fqn, entry]));
  const decisions: ReadonlyArray<PublishSelectionDecision> = [
    ...identities.map((identity): PublishSelectionDecision => {
      const included = selectedByFqn.get(identity.fqn);
      const excluded = args.excludes.some((selector) => matchesSelector(identity, selector));
      const disposition =
        included?.skipReason === "not_authored"
          ? "not-authored"
          : included?.skipReason === "not_publishable"
            ? "not-publishable"
            : included !== undefined
              ? "included"
              : excluded
                ? "excluded"
                : identity.authored
                  ? "excluded"
                  : "not-authored";
      const reason =
        disposition === "included"
          ? "selected"
          : disposition === "not-authored"
            ? "not_authored"
            : disposition === "not-publishable"
              ? "not_publishable"
              : "excluded";
      return {
        id: identity.fqn,
        ...(args.selectors.find((selector) => matchesSelector(identity, selector)) === undefined
          ? {}
          : { selector: args.selectors.find((selector) => matchesSelector(identity, selector)) }),
        target: {
          owner: identity.owner,
          type: identity.type,
          name: decodeExtensionNameSync(identity.name),
        },
        origin:
          included?.includedDependency === true
            ? "dependency-expansion"
            : args.selectors.length > 0
              ? "explicit-selector"
              : "bulk-selection",
        disposition,
        reason,
        referencedBy: included?.includedBy ?? [],
      };
    }),
    ...entries.flatMap((entry): ReadonlyArray<PublishSelectionDecision> =>
      identities.some((identity) => identity.fqn === entry.fqn)
        ? []
        : [
            {
              id: entry.fqn,
              target: {
                owner: entry.owner,
                type: entry.type,
                name: decodeExtensionNameSync(entry.name),
              },
              origin: "dependency-expansion",
              disposition: entry.skipReason === "not_authored" ? "not-authored" : "not-publishable",
              reason: entry.skipReason === "not_authored" ? "not_authored" : "not_publishable",
              referencedBy: entry.includedBy ?? [],
            },
          ],
    ),
    ...catalog.flatMap((entry, index): ReadonlyArray<PublishSelectionDecision> =>
      resolvedIdentities[index] === undefined
        ? [
            {
              id: `unmanaged:${entry.type}:${entry.name}`,
              origin: args.selectors.length > 0 ? "explicit-selector" : "bulk-selection",
              disposition: "unmanaged",
              reason: "unmanaged",
              referencedBy: [],
            },
          ]
        : [],
    ),
    ...args.selectors.flatMap((selector): ReadonlyArray<PublishSelectionDecision> =>
      identities.some((entry) => matchesSelector(entry, selector))
        ? []
        : [
            {
              id: `selector:${selector}`,
              selector,
              origin: "explicit-selector",
              disposition: "unmatched",
              reason: "unmatched_selector",
              referencedBy: [],
            },
          ],
    ),
  ];
  return {
    mode,
    decisions,
    identities,
    entries: [
      ...entries.filter((entry) => entry.includedDependency === true),
      ...entries.filter((entry) => entry.includedDependency !== true),
    ],
  } satisfies PublishSelection;
});

/**
 * The registry a publish addresses: a configured name or absolute HTTP(S) URL,
 * otherwise the default configured source, through the invocation's one
 * Registry selection.
 */
export const resolveTargetRegistry = Effect.fn("Publish.resolveTargetRegistry")(function* (
  requested: Option.Option<string>,
) {
  const selected = yield* (yield* RegistryContext).target(requested);
  return { name: selected.name, endpoint: selected.endpoint } satisfies TargetRegistry;
});

const developmentRootWarning = (
  plan: ArchivePlan,
  ignoreDeclared: boolean,
): ReadonlyArray<string> => {
  if (ignoreDeclared) return [];
  const likelyDevelopmentRoots = ["evals/", "tests/", "fixtures/", "benchmarks/"];
  const developmentRoots = likelyDevelopmentRoots.filter((root) =>
    plan.included.some((file) => file.path.startsWith(root)),
  );
  return developmentRoots.length === 0
    ? []
    : [
        `Review the Registry distribution boundary: ${developmentRoots.join(", ")} ${developmentRoots.length === 1 ? "is" : "are"} included and publish.exclude has no explicit decision. Shipping these files may be intentional; AXM never excludes them automatically.`,
      ];
};

/** The archive path the Registry reads a version's changelog from. */
const ROOT_CHANGELOG = "CHANGELOG.md";

/**
 * The next step that selects a left-out root CHANGELOG.md, from the rule that
 * left it out. Only an include list's miss is fixed by adding to that list;
 * without one, adding an include would turn the selection into an allowlist
 * that drops the rest of the payload.
 */
const changelogSelectionStep = (origin: ArchivePlan["excluded"][number]["ruleOrigin"]): string => {
  switch (origin?.kind) {
    case "manifest":
      return origin.field === "exclude"
        ? `Narrow the publish.exclude pattern that matches ${ROOT_CHANGELOG}.`
        : `Add /${ROOT_CHANGELOG} to publish.include.`;
    case "gitignore":
      return `Narrow the rule at ${origin.file}:${origin.line} that matches ${ROOT_CHANGELOG}.`;
    case "builtin":
    case undefined:
      return `Add /${ROOT_CHANGELOG} to publish.include.`;
  }
};

/**
 * The reminder an authored extension gets when its root CHANGELOG.md will not
 * describe the version it publishes: the planned archive leaves the file out,
 * or its file has no entry for the version. A package without the file on
 * disk gets none, and the warning never blocks a publish. A missing entry's
 * suggested heading takes the file's own entry level, since a heading at any
 * other level would not become an entry.
 */
const changelogEntryWarning = (plan: ArchivePlan, archive: ValidatedArchive, version: string) =>
  Effect.gen(function* () {
    const excluded = plan.excluded.find((file) => file.sourcePath === ROOT_CHANGELOG);
    if (excluded !== undefined) {
      return [
        `${ROOT_CHANGELOG} is not selected for the archive, so version ${version} publishes without a changelog. ${changelogSelectionStep(excluded.ruleOrigin)}`,
      ];
    }
    if (!plan.included.some((file) => file.path === ROOT_CHANGELOG)) return [];
    const bytes = yield* archive.readEntry(ROOT_CHANGELOG).pipe(
      Effect.mapError((cause) =>
        publishRefused({
          category: "internal",
          detail: `Cannot read ${ROOT_CHANGELOG} from the planned archive.`,
          cause,
        }),
      ),
    );
    const { entryLevel, entries } = parseChangelogEntries(new TextDecoder().decode(bytes));
    return entries.some((entry) => entry.version === version)
      ? []
      : [
          `${ROOT_CHANGELOG} has no entry for version ${version}. Add a \`${"#".repeat(entryLevel ?? 2)} ${version}\` heading to ${ROOT_CHANGELOG}.`,
        ];
  });

/**
 * Turn one selected entry into a candidate: decode its manifest and settle
 * whether the Registry already has its version. An existing version is a
 * successful skip decided here, before any of its content is prepared; only a
 * version that will upload is validated, archived, and checked against the
 * Registry's version order.
 */
const envelopePattern = (value: string): string => {
  if (value.startsWith("#")) return value;
  const negative = value.startsWith("!");
  const pattern = negative ? value.slice(1) : value;
  const rooted = pattern.startsWith("/")
    ? `/src${pattern}`
    : pattern.replace(/\/$/, "").includes("/")
      ? `/src/${pattern}`
      : `/src/**/${pattern}`;
  return `${negative ? "!" : ""}${rooted}`;
};

export const decodeCandidate = Effect.fn("axm.publish.prepare")(function* (
  selected: SelectedEntry,
) {
  if (selected.skipReason === "not_authored" && selected.includedDependency !== true) {
    return yield* Effect.fail(
      preparationFailure(
        "not_authored",
        publishRefused({
          category: "conflict",
          detail: `${selected.fqn} is not authored by this workspace and cannot be published from mutable installed content. Run \`axm adopt ${selected.fqn}\` when this workspace should own it, or \`axm fork ${selected.fqn} <new-extension>\` for a separately authored identity.`,
          suggestions: [
            {
              description:
                "Adopt the canonical extension when this workspace should own and publish it.",
              cmd: `axm adopt ${selected.fqn}`,
            },
            {
              description:
                "Fork the extension when the published result should have a new identity.",
              cmd: `axm fork ${selected.fqn} <new-extension>`,
            },
          ],
        }),
      ),
    );
  }
  if (selected.skipReason !== undefined) return undefined;
  if (!isPublishableType(selected.type)) return undefined;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const extensionDir = selected.extensionDir;
  if (extensionDir === undefined) {
    return yield* publishRefused({
      category: "not_found",
      detail: `Canonical package for ${selected.fqn} is not available in this workspace.`,
    });
  }
  const manifestPath = path.join(extensionDir, manifestFilenameForType(selected.type));
  const manifestJson =
    selected.existingDirectoryVersion === undefined
      ? yield* fs.readFileString(manifestPath).pipe(
          Effect.flatMap((content) =>
            readManifestJsonSyntax(content, manifestPath).pipe(
              Effect.mapError((cause) => validation(`Invalid JSON in ${manifestPath}`, { cause })),
            ),
          ),
          Effect.mapError((cause) =>
            cause instanceof OperationRefused
              ? cause
              : publishRefused({
                  category: "not_found",
                  detail: `Missing manifest: ${manifestPath}`,
                  cause,
                }),
          ),
        )
      : {
          owner: selected.owner,
          type: selected.type,
          name: selected.name,
          version: selected.existingDirectoryVersion,
          ...(selected.sourcePublicationOptions === undefined
            ? {}
            : {
                publish: {
                  ...(selected.sourcePublicationOptions.include === undefined
                    ? {}
                    : {
                        include: selected.sourcePublicationOptions.include.map(envelopePattern),
                      }),
                  ...(selected.sourcePublicationOptions.exclude === undefined
                    ? {}
                    : {
                        exclude: selected.sourcePublicationOptions.exclude.map(envelopePattern),
                      }),
                },
              }),
        };
  const manifest = yield* Schema.decodeUnknownEffect(CandidateManifestSchema)(manifestJson).pipe(
    Effect.mapError((cause) => validation(`Invalid manifest: ${manifestPath}`, { cause })),
  );
  if (
    manifest.owner !== selected.owner ||
    manifest.type !== selected.type ||
    manifest.name !== selected.name
  ) {
    return yield* validation(
      `Manifest identity does not match configured extension ${selected.fqn}`,
    );
  }
  return { selected, manifest, manifestJson, manifestPath, extensionDir };
});

/**
 * Prepare one candidate, also handing its own source assessment, and nothing
 * else, what the preparation already observed of the package: the Git root
 * the archive's ignore discovery found from the package, when it walked for
 * one, and what the archive walk observed of each source entry, which the
 * assessment takes or releases.
 */
export const prepareCandidateForAssessment = Effect.fn("axm.publish.prepareCandidate")(function* (
  candidate: NonNullable<Effect.Success<ReturnType<typeof decodeCandidate>>>,
  index: Option.Option<ExtensionIndex>,
  backfillRequested: boolean,
) {
  const { selected, manifest, manifestJson, manifestPath, extensionDir } = candidate;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const version = {
    ...selected,
    type: selected.type,
    name: manifest.name,
    extensionDir,
    version: manifest.version,
    ...(manifest.dependencies === undefined ? {} : { dependencies: manifest.dependencies }),
    ...(manifest.publish?.visibility === undefined
      ? {}
      : { publishVisibility: manifest.publish.visibility }),
    extensionExists: Option.isSome(index),
  };
  // Published versions are immutable, yanked ones included: a version the
  // Registry already has is settled by its presence, whatever the local
  // content now holds or whichever checks this CLI now applies.
  if (
    Option.isSome(index) &&
    index.value.versions.some((entry) => entry.version === manifest.version)
  ) {
    return {
      candidate: {
        ...version,
        action: "skip",
        ...(index.value.visibility === undefined
          ? {}
          : { existingVisibility: index.value.visibility }),
      } satisfies ExistingVersionCandidate,
      source: {},
    };
  }
  let backfill = false;
  if (Option.isSome(index)) {
    // The registry index is ordered by publish time, not by semver, so the
    // highest published version has to be reduced over every entry. Yanked
    // versions count: their version numbers stay burned.
    const highestPublished = index.value.versions.reduce<Version | undefined>(
      (highest, entry) =>
        highest === undefined || semver.gt(entry.version, highest) ? entry.version : highest,
      undefined,
    );
    if (highestPublished !== undefined && semver.lt(manifest.version, highestPublished)) {
      if (!backfillRequested) {
        return yield* nonMonotonicVersionConflict({
          fqn: selected.fqn,
          version: manifest.version,
          highestPublished,
        });
      }
      backfill = true;
    }
  }
  if (selected.type === "mcp-server") {
    const { server } = yield* Schema.decodeUnknownEffect(McpServerManifestSchema)(
      manifestJson,
    ).pipe(Effect.mapError((cause) => validation(`Invalid manifest: ${manifestPath}`, { cause })));
    if (server.name.startsWith(`${MCP_SERVER_EXAMPLE_NAMESPACE}/`)) {
      return yield* validation(
        `Replace the example server.name in ${manifestPath} before publishing.`,
      );
    }
    if (!server.packages?.length && !server.remotes?.length) {
      return yield* validation(
        `Add a distribution to server.packages or server.remotes in ${manifestPath} before publishing.`,
      );
    }
  }
  // Bundle documents the Knowledge inspection read, by absolute path, until the
  // archive takes each one; nothing else holds these bytes.
  const inspectedDocuments = new Map<string, Uint8Array>();
  const takeInspectedDocument = (abs: string) => {
    const bytes = inspectedDocuments.get(abs);
    inspectedDocuments.delete(abs);
    return bytes;
  };
  if (selected.type === "knowledge") {
    const knowledgeManifest = yield* Schema.decodeUnknownEffect(KnowledgeManifestSchema)(
      manifestJson,
    ).pipe(Effect.mapError((cause) => validation(`Invalid manifest: ${manifestPath}`, { cause })));
    const sourceRoot = path.join(extensionDir, KNOWLEDGE_SOURCE_DIR);
    const inspection = yield* collectKnowledgeBundleEntries(sourceRoot).pipe(
      Effect.flatMap((entries) =>
        inspectKnowledgeEntries(entries, (relativePath) => {
          const abs = path.join(sourceRoot, relativePath);
          // Decoded exactly as readFileString decodes; the bytes wait for the archive.
          return fs.readFile(abs).pipe(
            Effect.map((bytes) => {
              inspectedDocuments.set(abs, bytes);
              return new TextDecoder().decode(bytes);
            }),
          );
        }),
      ),
      Effect.mapError((cause) =>
        validation(`Failed to inspect Knowledge bundle: ${selected.fqn}`, { cause }),
      ),
    );
    const blocking = inspection.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
    if (blocking.length > 0) {
      return yield* validation(
        `Knowledge publish validation failed for ${selected.fqn}: ${blocking
          .map((diagnostic) => `${diagnostic.relativePath}: ${diagnostic.message}`)
          .join("; ")}`,
      );
    }
    // The manifest dialect selects how the registry serves the bundle, while
    // the inspector validates against the root index declaration. A mismatch
    // would validate one dialect and publish another.
    if (inspection.okfVersion !== knowledgeManifest.format.version) {
      return yield* validation(
        `Knowledge bundle ${selected.fqn} declares okf_version ${inspection.okfVersion} in src/index.md but format.version ${knowledgeManifest.format.version} in its manifest.`,
        {
          suggestions: [
            {
              description: `Set both to the same OKF version (${knowledgeManifest.format.version}).`,
            },
          ],
        },
      );
    }
  }
  // Total over `PublishableType`: adding a publishable type without a
  // `PublishLintArgs` arm is a compile error here, not a silently skipped gate.
  if (selected.existingDirectoryVersion === undefined) {
    yield* runPublishLintGate({
      type: selected.type,
      extensionDir,
      manifestJson,
      platform: { fs, path },
    });
  }
  const publicationOptions =
    selected.existingDirectoryVersion === undefined
      ? manifest.publish
      : selected.sourcePublicationOptions;
  const plannedArchive = yield* prepareZipArchive(
    extensionDir,
    {
      ...(yield* publishArchiveOptions(selected.type, publicationOptions)),
      ...(selected.existingDirectoryVersion === undefined
        ? {}
        : {
            skillEnvelope: new TextEncoder().encode(`${JSON.stringify(manifestJson, null, 2)}\n`),
          }),
    },
    takeInspectedDocument,
  );
  inspectedDocuments.clear();
  const archive = plannedArchive.archive;
  const archivePlan: ArchivePlan = {
    ...plannedArchive.plan,
    warnings: [
      ...plannedArchive.plan.warnings,
      ...developmentRootWarning(
        plannedArchive.plan,
        manifest.publish?.include !== undefined || manifest.publish?.exclude !== undefined,
      ),
      // A --path publish carries the folder's changelog as payload under src/.
      ...(selected.existingDirectoryVersion === undefined
        ? yield* changelogEntryWarning(plannedArchive.plan, archive, manifest.version)
        : []),
    ],
  };
  // Guardrails run on the built bytes and only ever reject: the uploaded
  // archive is exactly the one these checks and the integrity digest saw.
  yield* checkForbiddenSourceEntries(archive.entries).pipe(
    Effect.mapError((cause) =>
      validation(`Refusing to publish ${selected.fqn}: ${cause.message}`, {
        suggestions: [{ description: "Remove the unsafe entry from the extension directory." }],
        cause,
      }),
    ),
  );
  yield* Effect.fromResult(enforceArchiveSizeLimit(archive.byteLength)).pipe(
    Effect.mapError((cause) =>
      validation(`Cannot publish ${selected.fqn}: ${cause.detail}`, { cause }),
    ),
  );
  const { integrity, sha256: archiveDigest } = plannedArchive.digests();
  yield* normalizePublishInput({
    declaredIdentity: {
      owner: selected.owner,
      type: selected.type,
      name: manifest.name,
      version: manifest.version,
    },
    archive: {
      content: archive,
      archiveContentType: "application/zip",
      clientIntegrity: integrity,
    },
  }).pipe(
    Effect.mapError((cause) =>
      validation(
        `Filtered archive validation failed for ${selected.fqn}: ${"detail" in cause ? cause.detail : cause.message}`,
        { cause },
      ),
    ),
  );
  return {
    candidate: {
      ...version,
      action: "publish",
      manifestJson,
      ...(manifest.packages === undefined ? {} : { packages: manifest.packages }),
      ...(publicationOptions === undefined ? {} : { publishOptions: publicationOptions }),
      fileSelection: plannedArchive.selection,
      policyFingerprint: plannedArchive.policyFingerprint,
      archive,
      archiveSha256Hex: archiveDigest,
      archivePlan,
      integrity,
      backfill,
    } satisfies UploadCandidate,
    source: {
      ...(plannedArchive.gitRoot === undefined ? {} : { repositoryRoot: plannedArchive.gitRoot }),
      ...(plannedArchive.sourceObservations === undefined
        ? {}
        : { observations: plannedArchive.sourceObservations }),
    },
  };
});

/**
 * Per-type publish selection: a bare name means "this type's extension with
 * that name", and a fully qualified selector must name the same type the
 * command group addresses.
 */
const normalizeTypeSelector = (
  type: PublishableType,
  selector: string,
): Result.Result<string, OperationRefused> => {
  if (!selector.startsWith("@"))
    return Result.succeed(`${extensionTypeToPlural[type]}/${selector}`);
  const parsed = parseFqn(selector);
  if (Result.isFailure(parsed)) {
    return Result.fail(
      validation(`Invalid fully qualified name: ${selector}`, { cause: parsed.failure }),
    );
  }
  return parsed.success.type === type
    ? Result.succeed(selector)
    : Result.fail(
        validation(`Expected a ${extensionTypeToPlural[type]} selector, got ${selector}`),
      );
};

/**
 * Qualify selectors and exclusions for one publication type. A malformed
 * FQN or a reference to a different type refuses the entire selection.
 * No selectors means every authored extension of that type.
 *
 * @example
 * ```ts
 * import { normalizeTypePublishSelection } from "@agentxm/workspace-features/publishing"
 * const selection = normalizeTypePublishSelection({
 *   type: "skill", selectors: ["review"], owners: [], excludes: []
 * })
 * ```
 */
export const normalizeTypePublishSelection = (args: {
  readonly type: PublishableType;
  readonly selectors: ReadonlyArray<string>;
  readonly owners: ReadonlyArray<string>;
  readonly excludes: ReadonlyArray<string>;
}): Result.Result<
  Pick<PublishRequest, "selectors" | "owners" | "types" | "excludes">,
  OperationRefused
> =>
  Result.gen(function* () {
    const selectors: string[] = [];
    const excludes: string[] = [];
    for (const item of args.selectors)
      selectors.push(yield* normalizeTypeSelector(args.type, item));
    for (const item of args.excludes) excludes.push(yield* normalizeTypeSelector(args.type, item));
    return {
      selectors,
      owners: args.owners,
      types: selectors.length === 0 ? [args.type] : [],
      excludes,
    };
  });
