import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import {
  evaluateHookInstallability,
  agentById,
} from "@agentxm/extension-model/unstable/agent-capabilities";
import { requiredHookRuntimeFiles } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import { parseFrontmatterEffect } from "../content/frontmatter.js";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions";
import { inspectKnowledgeEntries, type KnowledgeBundleEntry } from "../knowledge/okf.js";
import { resolveSubagentPackage } from "../content/subagent-content.js";
import type { ArchiveGuardrailError, ZipEntry } from "./archive-guardrails.js";
import type { ResolvedManifest } from "./manifest-policy.js";

/** A type-specific package invariant failed against the filtered archive. */
export class FilteredPackageError extends Data.TaggedError("FilteredPackageError")<{
  readonly code: "required_file_missing" | "content_invalid" | "reference_invalid";
  readonly detail: string;
  readonly path?: string;
}> {}

export interface ValidateFilteredPackageArgs {
  readonly type: ExtensionType;
  readonly entries: ReadonlyArray<ZipEntry>;
  readonly manifest: ResolvedManifest;
  readonly readEntry: (
    fileName: string,
  ) => Effect.Effect<Uint8Array, ArchiveGuardrailError | FilteredPackageError>;
}

const rawField = (raw: unknown, field: string): unknown =>
  Predicate.isObject(raw) ? Reflect.get(raw, field) : undefined;

const requireEntry = (
  entries: ReadonlyArray<ZipEntry>,
  path: string,
): Effect.Effect<ZipEntry, FilteredPackageError> => {
  const found = entries.find((entry) => entry.fileName === path);
  return found === undefined
    ? Effect.fail(
        new FilteredPackageError({
          code: "required_file_missing",
          detail: `Filtered ${path} is required by this extension type.`,
          path,
        }),
      )
    : Effect.succeed(found);
};

const readText = (
  args: ValidateFilteredPackageArgs,
  path: string,
): Effect.Effect<string, FilteredPackageError> =>
  Effect.gen(function* () {
    yield* requireEntry(args.entries, path);
    const bytes = yield* args.readEntry(path).pipe(
      Effect.mapError(
        () =>
          new FilteredPackageError({
            code: "content_invalid",
            detail: `Could not read filtered package file "${path}".`,
            path,
          }),
      ),
    );
    return new TextDecoder().decode(bytes);
  });

/**
 * Validate the complete type-specific package after Registry-only filtering. Content and
 * read errors become FilteredPackageError.
 *
 * @example
 * ```ts
 * import { validateFilteredPackage, type ValidateFilteredPackageArgs } from "@agentxm/extension-content"
 *
 * const check = (pkg: ValidateFilteredPackageArgs) => validateFilteredPackage(pkg)
 * ```
 */
export const validateFilteredPackage = (
  args: ValidateFilteredPackageArgs,
): Effect.Effect<void, FilteredPackageError> =>
  Effect.gen(function* () {
    switch (args.type) {
      case "skill": {
        const path = "src/SKILL.md";
        // The envelope owns Registry identity. Authoring lint owns the chosen
        // frontmatter convention; ingest must not rewrite or reject upstream metadata.
        yield* readText(args, path);
        return;
      }
      case "subagent": {
        const manifest = args.manifest.validated;
        if (manifest.type !== "subagent")
          return yield* new FilteredPackageError({
            code: "reference_invalid",
            detail: "Filtered Subagent package must have a validated Subagent manifest.",
          });
        yield* resolveSubagentPackage({
          manifest,
          readFile: (path) => readText(args, path),
        }).pipe(
          Effect.mapError((error) =>
            error instanceof FilteredPackageError
              ? error
              : new FilteredPackageError({
                  code:
                    error.reason === "reference-invalid" ? "reference_invalid" : "content_invalid",
                  detail: error.detail,
                  ...(error.source === undefined ? {} : { path: error.source }),
                }),
          ),
        );
        return;
      }
      case "rule": {
        const path = "src/RULE.md";
        const content = yield* readText(args, path);
        yield* parseFrontmatterEffect(content).pipe(
          Effect.mapError(
            () =>
              new FilteredPackageError({
                code: "content_invalid",
                detail: `Filtered "${path}" contains invalid frontmatter.`,
                path,
              }),
          ),
        );
        return;
      }
      case "hook": {
        const manifest = args.manifest.validated;
        if (manifest.type !== "hook")
          return yield* new FilteredPackageError({
            code: "reference_invalid",
            detail: "Filtered Hook package must have a validated Hook manifest.",
          });
        if (manifest.reviewRequired)
          return yield* new FilteredPackageError({
            code: "content_invalid",
            detail: "Declare imported Hook behavior and remove reviewRequired before publishing.",
          });
        for (const implementation of manifest.implementations) {
          for (const binding of implementation.bindings) {
            const verdict = evaluateHookInstallability(
              agentById(implementation.protocol),
              binding,
              manifest.bindings[binding.id],
              "publication",
            );
            if (!verdict.installable)
              return yield* new FilteredPackageError({
                code: "content_invalid",
                detail: `${implementation.id}/${binding.id}: ${verdict.reason}`,
              });
          }
        }
        for (const file of requiredHookRuntimeFiles(manifest))
          yield* requireEntry(args.entries, file);
        return;
      }
      case "knowledge": {
        if (rawField(args.manifest.raw, "bundleRoot") !== "src") {
          return yield* new FilteredPackageError({
            code: "reference_invalid",
            detail: "Knowledge bundleRoot must resolve to the filtered src directory.",
          });
        }
        yield* readText(args, "src/index.md");
        const sourcePrefix = "src/";
        const knowledgeEntries = args.entries
          .filter((entry) => entry.fileName.startsWith(sourcePrefix))
          .map<KnowledgeBundleEntry>((entry) => ({
            relativePath: entry.fileName.slice(sourcePrefix.length),
            type: "File",
            size: BigInt(entry.uncompressedSize),
          }));
        const inspection = yield* inspectKnowledgeEntries(knowledgeEntries, (relativePath) =>
          readText(args, `${sourcePrefix}${relativePath}`),
        );
        const errors = inspection.diagnostics.filter(
          (diagnostic) => diagnostic.severity === "error",
        );
        if (errors.length > 0) {
          return yield* new FilteredPackageError({
            code: "content_invalid",
            detail: `Filtered Knowledge bundle is invalid: ${errors
              .map((diagnostic) => `${diagnostic.relativePath}: ${diagnostic.message}`)
              .join("; ")}`,
          });
        }
        return;
      }
      case "mcp-server":
      case "pack":
        return;
    }
  });
