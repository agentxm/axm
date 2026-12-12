import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import * as Predicate from "effect/Predicate";
import { readManifestJsonSyntax } from "../content/syntax.js";
import { observeArchiveWork } from "./archive-observation.js";
import {
  ExtensionNameSchema,
  ExtensionTypeSchema,
  manifestFilenameForType,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import { HookManifestSchema } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import { HandleSchema } from "@agentxm/extension-model/unstable/extensions/handle";
import { KnowledgeManifestSchema } from "@agentxm/extension-model/unstable/knowledge/manifest-schema";
import { McpServerManifestSchema } from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { RuleManifestSchema } from "@agentxm/extension-model/unstable/rules/manifest-schema";
import { SkillManifestSchema } from "@agentxm/extension-model/unstable/skills/manifest-schema";
import { SubagentManifestSchema } from "@agentxm/extension-model/unstable/subagents/manifest-schema";
import { VersionSchema } from "@agentxm/extension-model/unstable/version-constraints";
import type { ArchiveGuardrailError, ZipEntry } from "./archive-guardrails.js";

export class ManifestError extends Data.TaggedError("ManifestError")<{
  readonly code:
    | "manifest_missing"
    | "manifest_unreadable"
    | "manifest_multiple"
    | "manifest_invalid_json"
    | "manifest_schema_invalid"
    | "companion_package_purl_has_version"
    | "companion_package_scheme_mismatch"
    | "companion_package_invalid"
    | "declared_manifest_mismatch";
  readonly detail: string;
  readonly details?: unknown;
  readonly cause?: unknown;
}> {}

export const ManifestIdentitySchema = Schema.Struct({
  owner: HandleSchema.pipe(Schema.annotateKey({ messageMissingKey: "owner is required" })),
  type: ExtensionTypeSchema.pipe(Schema.annotateKey({ messageMissingKey: "type is required" })),
  name: ExtensionNameSchema.pipe(Schema.annotateKey({ messageMissingKey: "name is required" })),
  version: VersionSchema.pipe(Schema.annotateKey({ messageMissingKey: "version is required" })),
}).annotate({
  identifier: "ManifestIdentity",
  title: "Manifest Identity",
  description:
    "The key identity fields from a manifest: who owns it, what type, its name, and version.",
});

export type ManifestIdentity = Schema.Schema.Type<typeof ManifestIdentitySchema>;

const MANIFEST_SCHEMA_BY_TYPE = {
  skill: SkillManifestSchema,
  "mcp-server": McpServerManifestSchema,
  subagent: SubagentManifestSchema,
  pack: PackManifestSchema,
  rule: RuleManifestSchema,
  hook: HookManifestSchema,
  knowledge: KnowledgeManifestSchema,
} satisfies Record<ExtensionType, Schema.Top>;

export type ExtensionManifest = Schema.Schema.Type<(typeof MANIFEST_SCHEMA_BY_TYPE)[ExtensionType]>;

/**
 * Select the schema for a supported extension kind, retaining its specific decoded type.
 *
 * @example
 * ```ts
 * import { manifestSchemaForType } from "@agentxm/extension-content"
 *
 * const skill = manifestSchemaForType("skill")
 * ```
 */
export const manifestSchemaForType = <T extends ExtensionType>(type: T) =>
  MANIFEST_SCHEMA_BY_TYPE[type];

export interface ManifestResolutionInput {
  readonly type: ExtensionType;
  readonly entries: readonly ZipEntry[];
  readonly readEntry: (fileName: string) => Effect.Effect<Uint8Array, ArchiveGuardrailError>;
}

export interface ResolvedManifest {
  readonly identity: ManifestIdentity;
  readonly raw: unknown;
  readonly validated: ExtensionManifest;
  readonly fileName: string;
}

const purlHasVersion = (value: string): boolean => {
  const queryStart = value.search(/[?#]/);
  const comparable = queryStart === -1 ? value : value.slice(0, queryStart);
  const lastSlash = comparable.lastIndexOf("/");
  return lastSlash >= 0 && comparable.indexOf("@", lastSlash + 1) !== -1;
};

const purlType = (value: string): string | undefined => {
  const match = /^pkg:([^/]+)\//i.exec(value);
  return match?.[1]?.toLowerCase();
};

const versScheme = (value: string): string | undefined => {
  const match = /^vers:([^/]+)\//i.exec(value);
  return match?.[1]?.toLowerCase();
};

const classifyCompanionPackageManifestError = (
  raw: unknown,
): { readonly code: ManifestError["code"]; readonly detail: string } | undefined => {
  if (typeof raw !== "object" || raw === null || !("packages" in raw)) {
    return undefined;
  }

  const packages = Reflect.get(raw, "packages");
  if (!Array.isArray(packages)) {
    return {
      code: "companion_package_invalid",
      detail: "Manifest packages must be an array of companion package objects.",
    };
  }

  for (const entry of packages) {
    if (!Predicate.isObject(entry)) {
      return {
        code: "companion_package_invalid",
        detail:
          "Manifest packages entries must be objects with purl and optional versionRange fields.",
      };
    }

    const purl = Reflect.get(entry, "purl");
    if (typeof purl !== "string") {
      return {
        code: "companion_package_invalid",
        detail: "Manifest packages entries must include a purl string.",
      };
    }

    if (purlHasVersion(purl)) {
      return {
        code: "companion_package_purl_has_version",
        detail:
          "Companion package purls are identities, not pins. Move versions into versionRange.",
      };
    }

    const versionRange = Reflect.get(entry, "versionRange");
    if (versionRange !== undefined && typeof versionRange !== "string") {
      return {
        code: "companion_package_invalid",
        detail: "Manifest packages versionRange must be a VERS string.",
      };
    }

    const packageType = purlType(purl);
    const rangeScheme = typeof versionRange === "string" ? versScheme(versionRange) : undefined;
    if (packageType !== undefined && rangeScheme !== undefined && packageType !== rangeScheme) {
      return {
        code: "companion_package_scheme_mismatch",
        detail: "Companion package purl ecosystem must match the versionRange VERS scheme.",
      };
    }
  }

  // No concrete companion-package problem found: the schema decode failed for an
  // unrelated reason, so let the caller fall back to a generic manifest error
  // rather than misreporting it as companion_package_invalid.
  return undefined;
};

/**
 * Resolve the matching archive manifest. Read failures propagate and missing, ambiguous or
 * invalid manifests fail with ManifestError.
 *
 * @example
 * ```ts
 * import { resolveManifest, type ValidatedArchive } from "@agentxm/extension-content"
 *
 * const resolveSkill = (archive: ValidatedArchive) =>
 *   resolveManifest({ type: "skill", entries: archive.entries, readEntry: (file) => archive.readEntry(file) })
 * ```
 */
export const resolveManifest = (
  input: ManifestResolutionInput,
): Effect.Effect<ResolvedManifest, ManifestError | ArchiveGuardrailError> =>
  Effect.gen(function* () {
    const expectedFilename = manifestFilenameForType(input.type);

    const [manifestEntry, ...rest] = input.entries.filter((entry) => {
      const normalized = entry.fileName.replace(/\\/g, "/");
      return (
        normalized === expectedFilename ||
        normalized.toLowerCase() === expectedFilename.toLowerCase()
      );
    });

    if (manifestEntry === undefined) {
      return yield* new ManifestError({
        code: "manifest_missing",
        detail: `Expected manifest file "${expectedFilename}" not found in archive root.`,
      });
    }

    if (rest.length > 0) {
      const allCandidates = [manifestEntry, ...rest];
      return yield* new ManifestError({
        code: "manifest_multiple",
        detail: `Multiple manifest candidates found for type "${input.type}": ${allCandidates.map((candidate) => candidate.fileName).join(", ")}.`,
      });
    }

    const rawBytes = yield* input.readEntry(manifestEntry.fileName);
    const text = new TextDecoder().decode(rawBytes);

    const parsed = yield* readManifestJsonSyntax(text, undefined, (parse) =>
      observeArchiveWork("parse-manifest", parse),
    ).pipe(
      Effect.mapError(
        () =>
          new ManifestError({
            code: "manifest_invalid_json",
            detail: `Manifest file "${manifestEntry.fileName}" contains invalid JSON.`,
          }),
      ),
    );

    const schema = manifestSchemaForType(input.type);
    const validated = yield* Effect.suspend(() =>
      Schema.decodeUnknownEffect(schema)(parsed, { onExcessProperty: "error" }),
    ).pipe(
      Effect.withSpan("axm.archive.decode-manifest"),
      Effect.mapError((error) => {
        const companionPackageError = classifyCompanionPackageManifestError(parsed);
        return new ManifestError({
          code: companionPackageError?.code ?? "manifest_schema_invalid",
          detail:
            companionPackageError?.detail ??
            `Manifest file "${manifestEntry.fileName}" does not conform to the ${input.type} manifest schema.`,
          details: SchemaIssue.makeFormatterDefault()(error.issue),
        });
      }),
    );

    const identity: ManifestIdentity = {
      owner: validated.owner,
      type: validated.type,
      name: validated.name,
      version: validated.version,
    };

    return {
      identity,
      raw: parsed,
      validated,
      fileName: manifestEntry.fileName,
    };
  });

/**
 * Compare the declared owner, type, name and version with the manifest and report mismatches
 * as a failed Result.
 *
 * @example
 * ```ts
 * import { validateDeclaredManifestAlignment, type ManifestIdentity, type ResolvedManifest } from "@agentxm/extension-content"
 *
 * const compare = (requested: ManifestIdentity, actual: ResolvedManifest) =>
 *   validateDeclaredManifestAlignment(requested, actual.identity)
 * ```
 */
export const validateDeclaredManifestAlignment = (
  declaredIdentity: ManifestIdentity,
  manifest: ManifestIdentity,
): Result.Result<void, ManifestError> => {
  const mismatches: string[] = [];

  if (declaredIdentity.name !== manifest.name) {
    mismatches.push(`name: declared="${declaredIdentity.name}" manifest="${manifest.name}"`);
  }
  if (declaredIdentity.owner !== manifest.owner) {
    mismatches.push(`owner: declared="${declaredIdentity.owner}" manifest="${manifest.owner}"`);
  }
  if (declaredIdentity.type !== manifest.type) {
    mismatches.push(`type: declared="${declaredIdentity.type}" manifest="${manifest.type}"`);
  }
  if (declaredIdentity.version !== manifest.version) {
    mismatches.push(
      `version: declared="${declaredIdentity.version}" manifest="${manifest.version}"`,
    );
  }

  if (mismatches.length > 0) {
    return Result.fail(
      new ManifestError({
        code: "declared_manifest_mismatch",
        detail: `Declared publish identity and manifest identity disagree: ${mismatches.join(", ")}.`,
        details: { declaredIdentity, manifest },
      }),
    );
  }

  return Result.void;
};
