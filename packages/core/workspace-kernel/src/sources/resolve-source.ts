import { validateArtifactUrl } from "./http-download.js";
/**
 * Source resolution: classifies input via parseInputPattern, then routes
 * each pattern type to the appropriate resolution logic.
 *
 * Forge shorthands and known browser URLs are normalized into generic Git
 * sources. Clone URLs and SCP addresses are accepted without host
 * configuration.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import {
  bindRegistrySource,
  desiredReachability,
  unresolvedPackRoutesText,
} from "../workspace-state/index.js";
import * as Option from "effect/Option";
import type { RegistryClientFactory } from "@agentxm/registry-client";

import {
  parseInputPattern,
  parseExternalLocator,
  type ExternalLocatorPattern,
} from "@agentxm/extension-model/unstable/sources/parser";
import type { RegistrySource, Source } from "@agentxm/extension-model/unstable/sources/types";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  type ExtensionName,
  type ExtensionType,
  type ExtensionTypePlural,
  workspaceSubjectNoun,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions";
import {
  SourceHostNotConfigured,
  SourceNotResolvable,
  SourceSyntaxInvalid,
  type SourceResolutionFailure,
} from "./errors.js";
import { WorkspaceCatalog } from "./workspace-catalog.js";

/** Resolve Git, HTTP and path locators without consulting workspace identities. */
export const resolveExternalLocator = Effect.fnUntraced(function* (
  pattern: ExternalLocatorPattern,
) {
  const parsed = parseExternalLocator(pattern);
  if (Result.isFailure(parsed)) return yield* new SourceSyntaxInvalid({ detail: parsed.failure });
  if (parsed.success.type === "http") yield* validateArtifactUrl(parsed.success.url);
  return parsed.success;
});

/** Route NameInput through the complete desired extension graph. */
const routeNameInput = (
  name: string,
  _input: string,
  expectedType: ExtensionType = "skill",
): Effect.Effect<
  Source,
  SourceResolutionFailure,
  FileSystem.FileSystem | RegistryClientFactory | Path.Path | WorkspaceCatalog
> =>
  Effect.gen(function* () {
    const catalog = yield* WorkspaceCatalog;
    const graph = yield* catalog.desiredExtensionGraph;
    // A desired node answers the name whatever else is unresolved; only the
    // negative answer needs every active Pack's routes established.
    const reachability = desiredReachability(graph, { type: expectedType, name });
    if (reachability.decision === "reached" && reachability.node.source !== undefined) {
      return yield* resolveSource(reachability.node.source);
    }
    if (reachability.decision === "unknown") {
      return yield* new SourceNotResolvable({
        category: "conflict",
        detail: `Cannot resolve the ${workspaceSubjectNoun(expectedType).singular} while a configured Pack's routes are unresolved: ${unresolvedPackRoutesText(reachability.blockers)}.`,
        recover: "Repair or reinstall the configured packs, then retry.",
      });
    }

    return yield* new SourceNotResolvable({
      category: "validation",
      detail: `Unknown ${workspaceSubjectNoun(expectedType).singular} "${name}".`,
      suggestions: [
        {
          description: `Inspect configured ${workspaceSubjectNoun(expectedType).singular} entries.`,
          invocation: { command: [toExtensionTypePlural(expectedType), "list"], arguments: [] },
        },
      ],
    });
  });

/** Route RegistryPatternInput: find matching registry config and intersect with params. */
const routeRegistryInput = (
  pattern: {
    readonly sourceName: string;
    readonly type: Option.Option<ExtensionTypePlural>;
    readonly owner: Handle;
    readonly name: Option.Option<ExtensionName>;
  },
  _input: string,
) =>
  Effect.gen(function* () {
    const catalog = yield* WorkspaceCatalog;
    // Name filtering is handled in the find phase; this routing step only resolves registry host.

    const sources = yield* catalog.configuredSources.pipe(
      Effect.mapError(
        (e) =>
          new SourceNotResolvable({
            category: "validation",
            detail: `Failed to get source ${pattern.sourceName}: ${e._tag}`,
          }),
      ),
    );
    const configured = Option.fromUndefinedOr(
      sources.find((source) => source.name === pattern.sourceName),
    );
    if (Option.isNone(configured) || configured.value.type !== "registry") {
      return yield* new SourceHostNotConfigured({
        detail: `No Registry source named "${pattern.sourceName}" is configured`,
      });
    }
    return {
      type: "registry" as const,
      name: configured.value.name,
      location: configured.value.location,
      owner: Option.some(pattern.owner),
    } satisfies RegistrySource;
  });

/**
 * Resolve a source string into a fully resolved `Source`.
 *
 * Classifies the input via `parseInputPattern`, then routes each pattern
 * type to the appropriate resolution logic. Forge-shaped inputs become
 * generic Git sources; registry aliases remain settings-backed.
 *
 * @experimental This API is unstable and may change without notice.
 * @param input - The source string to resolve
 * @returns Effect containing a resolved `Source` or a typed resolution failure
 */
export const resolveSource = (
  input: string,
  options?: { readonly expectedType?: ExtensionType },
): Effect.Effect<
  Source,
  SourceResolutionFailure,
  FileSystem.FileSystem | RegistryClientFactory | Path.Path | WorkspaceCatalog
> =>
  Effect.gen(function* () {
    const trimmed = input.trim();
    if (!trimmed) {
      return yield* new SourceSyntaxInvalid({
        detail: "Source string cannot be empty",
      });
    }

    const parseResultOpt = parseInputPattern(trimmed);
    if (Option.isNone(parseResultOpt)) {
      return yield* new SourceSyntaxInvalid({
        detail: "Unable to parse source",
      });
    }

    const parsed = parseResultOpt.value;
    const pattern = parsed.pattern;
    switch (pattern.pattern) {
      case "url-input":
      case "git-scp-address":
      case "shorthand-input":
      case "slash-pattern":
      case "package-input":
      case "file-path-pattern":
        return yield* resolveExternalLocator(pattern);
      case "name-input":
        return yield* routeNameInput(
          pattern.name,
          parsed.originalInput,
          options?.expectedType ?? "skill",
        );
      case "registry-pattern-input":
        return yield* routeRegistryInput(
          {
            ...pattern,
            sourceName: bindRegistrySource(
              pattern.sourceName,
              yield* (yield* WorkspaceCatalog).defaultRegistry,
            ),
          },
          parsed.originalInput,
        );
      case "glob-input":
        return yield* new SourceSyntaxInvalid({
          detail: "Glob patterns are not supported where a single source is expected",
        });
      case "workspace-pattern-input":
        return {
          type: "workspace",
          owner: pattern.owner,
          extensionType: pattern.type,
          name: pattern.name,
        };
    }
    return yield* new SourceSyntaxInvalid({
      detail: "Unable to resolve source pattern",
    });
  });
