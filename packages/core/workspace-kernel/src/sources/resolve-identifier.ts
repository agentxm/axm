import type { RegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { SourceNotResolvable, type SourceResolutionFailure } from "./errors.js";
import {
  isInstallableExtensionType,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  ExtensionNameSchema,
  extensionTypePluralSentenceLabels,
  formatFqn,
  parseExtensionFqnParts,
  toExtensionTypePlural,
  type ExtensionName,
  type ExtensionType,
  type Handle,
} from "@agentxm/extension-model/unstable/extensions";
import { RegistryClientFactory } from "@agentxm/registry-client";
import {
  WorkspaceCatalog,
  type ConfiguredSourceHost,
  type DesiredExtensionGraphView,
} from "./workspace-catalog.js";
import { desiredIdentityFqn, unresolvedPackRoutes } from "../workspace-state/index.js";

/**
 * Every installable extension type an installed identifier can name.
 */
export type IdentifierResourceType = InstallableExtensionType;
export type IdentifierResolutionScope = "installed" | "registry" | "both";

interface ResolvedIdentifier {
  readonly input: string;
  readonly owner: Option.Option<Handle>;
  readonly type: IdentifierResourceType;
  readonly name: ExtensionName;
  readonly fqn: string;
  readonly installedName: Option.Option<string>;
  readonly registryLocation: Option.Option<RegistryEndpoint>;
  readonly registrySourceName: Option.Option<string>;
  readonly source: "installed" | "registry" | "passthrough";
}

export interface ResolveIdentifierArgs {
  /** The caller's captured local graph, shared across related identifier probes. */
  readonly installedGraph?: DesiredExtensionGraphView;
  readonly registrySources?: ReadonlyArray<ConfiguredSourceHost>;
  readonly input: string;
  readonly resourceType: IdentifierResourceType;
  readonly scope: IdentifierResolutionScope;
  readonly registrySourceName: string;
}

interface IdentifierCandidate {
  readonly owner: Option.Option<Handle>;
  readonly type: IdentifierResourceType;
  readonly name: ExtensionName;
  readonly fqn: string;
  readonly installedName: Option.Option<string>;
  readonly registryLocation: Option.Option<RegistryEndpoint>;
  readonly registrySourceName: Option.Option<string>;
  readonly source: "installed" | "registry";
}

interface IdentifierParts {
  readonly owner: Handle;
  readonly type: IdentifierResourceType;
  readonly name: ExtensionName;
}

const isIdentifierResourceType = (type: ExtensionType): type is IdentifierResourceType =>
  isInstallableExtensionType(type);

const decodeName = (input: string) =>
  Schema.decodeUnknownEffect(ExtensionNameSchema)(input).pipe(
    Effect.mapError(
      () =>
        new SourceNotResolvable({
          category: "not_found",
          detail: `No ${input} identifier could be resolved`,
          suggestions: [
            {
              description:
                "Use a valid bare name, or use a fully-qualified name like @owner/skills/name.",
            },
          ],
        }),
    ),
  );

const makeCandidate = (
  parts: IdentifierParts,
  installedName: Option.Option<string>,
  source: "installed" | "registry",
): IdentifierCandidate => ({
  owner: Option.some(parts.owner),
  type: parts.type,
  name: parts.name,
  fqn: formatFqn(parts),
  installedName,
  registryLocation: Option.none(),
  registrySourceName: Option.none(),
  source,
});

const matchesInput = (input: string, candidate: IdentifierCandidate): boolean =>
  candidate.fqn === input ||
  candidate.name === input ||
  (Option.isSome(candidate.installedName) && candidate.installedName.value === input);

const installedCandidates = (
  input: string,
  resourceType: IdentifierResourceType,
  capturedGraph?: DesiredExtensionGraphView,
): Effect.Effect<ReadonlyArray<IdentifierCandidate>, SourceResolutionFailure, WorkspaceCatalog> =>
  Effect.gen(function* () {
    const catalog = yield* WorkspaceCatalog;
    const graph = capturedGraph ?? (yield* catalog.desiredExtensionGraph);
    // A constraint conflict leaves membership intact, so identifiers still
    // resolve safely; the planner that selects a version reports the conflict.
    // Unresolved Pack routes or an identity problem leave the name set unknown.
    if (
      unresolvedPackRoutes(graph).length > 0 ||
      graph.problems.some((problem) => problem.type !== "constraint-conflict")
    ) {
      return yield* new SourceNotResolvable({
        category: "conflict",
        detail:
          "The desired extension graph is incomplete, so installed identifiers cannot be resolved safely.",
        suggestions: [
          {
            description: "Repair or reinstall the configured packs, then retry.",
            invocation: { command: ["sync"], arguments: [] },
          },
        ],
      });
    }

    return yield* candidatesFromNodes(input, resourceType, graph.nodes);
  });

/** Explicit declarations are already scoped, even if unrelated Pack routes are not known. */
const candidatesFromNodes = Effect.fnUntraced(function* (
  input: string,
  resourceType: IdentifierResourceType,
  nodes: DesiredExtensionGraphView["nodes"],
) {
  const candidates: IdentifierCandidate[] = [];
  for (const node of nodes) {
    if (node.type !== resourceType) continue;
    if (node.source === undefined) continue;
    const fqn = desiredIdentityFqn(node.identity);
    const parsedIdentity = Option.isSome(fqn) ? parseExtensionFqnParts(fqn.value) : undefined;
    const parts =
      parsedIdentity !== undefined && parsedIdentity.type === resourceType
        ? Option.some({
            owner: parsedIdentity.owner,
            type: resourceType,
            name: parsedIdentity.name,
          })
        : Option.none();
    if (Option.isSome(parts)) {
      candidates.push(makeCandidate(parts.value, Option.some(node.name), "installed"));
    } else if (node.name === input) {
      const decodedName = yield* decodeName(node.name);
      candidates.push({
        owner: Option.none<Handle>(),
        type: resourceType,
        name: decodedName,
        fqn: node.name,
        installedName: Option.some(node.name),
        registryLocation: Option.none(),
        registrySourceName: Option.none(),
        source: "installed",
      });
    }
  }

  // An extension can be installed under multiple local names (MCP connections).
  // The graph already merges shared owners of each logical node. Merging
  // distinct nodes by FQN here would silently choose the first local name.
  return candidates.filter((candidate) => matchesInput(input, candidate));
});

const registryCandidates = (
  input: string,
  resourceType: IdentifierResourceType,
  registrySourceName: string,
  capturedSources?: ReadonlyArray<ConfiguredSourceHost>,
): Effect.Effect<
  ReadonlyArray<IdentifierCandidate>,
  SourceResolutionFailure,
  WorkspaceCatalog | RegistryClientFactory
> =>
  Effect.gen(function* () {
    const name = yield* decodeName(input);
    const catalog = yield* WorkspaceCatalog;
    const registryClients = yield* RegistryClientFactory;
    const registrySources = (capturedSources ?? (yield* catalog.registrySourceHosts)).filter(
      (source) => source.name === registrySourceName,
    );

    const results = yield* Effect.forEach(
      registrySources,
      (sourceConfig) =>
        Effect.gen(function* () {
          const client = yield* registryClients.forEndpoint(sourceConfig.location);
          const result = yield* client.getExtensionsByScope({
            owner: "*",
            names: [name],
            types: [resourceType],
            limit: Option.none(),
            offset: 0,
          });
          return result.extensions.map((entry) => ({
            ...makeCandidate(
              {
                owner: entry.owner,
                type: resourceType,
                name: entry.name,
              },
              Option.none(),
              "registry",
            ),
            registryLocation: Option.some(sourceConfig.location),
            registrySourceName: Option.some(sourceConfig.name),
          }));
        }),
      { concurrency: 16 },
    );

    const matches = results.flat().filter((candidate) => candidate.name === name);
    return [...new Map(matches.map((candidate) => [candidate.fqn, candidate])).values()];
  });

const notFound = (
  input: string,
  resourceType: IdentifierResourceType,
  scope: IdentifierResolutionScope,
) =>
  new SourceNotResolvable({
    category: "not_found",
    detail: `"${input}" did not match any ${extensionTypePluralSentenceLabels[toExtensionTypePlural(resourceType)]} in ${scope} scope`,
    suggestions: [{ description: "Check the name, or re-run with a fully-qualified name." }],
  });

const ambiguous = (
  input: string,
  resourceType: IdentifierResourceType,
  scope: IdentifierResolutionScope,
  candidates: ReadonlyArray<IdentifierCandidate>,
) =>
  new SourceNotResolvable({
    category: "conflict",
    detail: `"${input}" matches more than one ${scope} ${extensionTypePluralSentenceLabels[toExtensionTypePlural(resourceType)]}: ${candidates.map((candidate) => candidate.fqn).join(", ")}`,
    suggestions: [{ description: "Re-run with the fully-qualified name." }],
  });

const resolveFromCandidates = (
  input: string,
  resourceType: IdentifierResourceType,
  scope: IdentifierResolutionScope,
  candidates: ReadonlyArray<IdentifierCandidate>,
) =>
  Effect.gen(function* () {
    if (candidates.length === 0) {
      return yield* notFound(input, resourceType, scope);
    }
    if (candidates.length > 1) {
      return yield* ambiguous(input, resourceType, scope, candidates);
    }
    const [candidate] = candidates;
    if (candidate === undefined) {
      return yield* notFound(input, resourceType, scope);
    }
    return {
      input,
      owner: candidate.owner,
      type: candidate.type,
      name: candidate.name,
      fqn: candidate.fqn,
      installedName: candidate.installedName,
      registryLocation: candidate.registryLocation,
      registrySourceName: candidate.registrySourceName,
      source: candidate.source,
    } satisfies ResolvedIdentifier;
  });

/**
 * Resolve a workspace or Registry identifier, rejecting ambiguous or unavailable matches
 * according to the requested resource type.
 */
export const resolveIdentifier = (args: ResolveIdentifierArgs) =>
  Effect.gen(function* () {
    const trimmed = args.input.trim();
    const parsed = parseExtensionFqnParts(trimmed);
    if (parsed !== undefined) {
      if (!isIdentifierResourceType(parsed.type) || parsed.type !== args.resourceType) {
        return yield* new SourceNotResolvable({
          category: "not_found",
          detail: `"${trimmed}" is not a ${args.resourceType} identifier`,
          suggestions: [
            {
              description: `Use a ${args.resourceType} identifier like @owner/${toExtensionTypePlural(args.resourceType)}/name.`,
            },
          ],
        });
      }

      if (args.scope === "installed" || args.scope === "both") {
        const installed = yield* installedCandidates(
          trimmed,
          args.resourceType,
          args.installedGraph,
        );
        if (installed.length > 0) {
          return yield* resolveFromCandidates(trimmed, args.resourceType, "installed", installed);
        }
        if (args.scope === "installed") {
          return yield* notFound(trimmed, args.resourceType, args.scope);
        }
      }

      return {
        input: trimmed,
        owner: Option.some(parsed.owner),
        type: args.resourceType,
        name: parsed.name,
        fqn: formatFqn(parsed),
        installedName: Option.some(parsed.name),
        registryLocation: Option.none(),
        registrySourceName: Option.some(args.registrySourceName),
        source: "passthrough" as const,
      } satisfies ResolvedIdentifier;
    }

    switch (args.scope) {
      case "installed": {
        const candidates = yield* installedCandidates(
          trimmed,
          args.resourceType,
          args.installedGraph,
        );
        return yield* resolveFromCandidates(trimmed, args.resourceType, args.scope, candidates);
      }
      case "registry": {
        const candidates = yield* registryCandidates(
          trimmed,
          args.resourceType,
          args.registrySourceName,
          args.registrySources,
        );
        return yield* resolveFromCandidates(trimmed, args.resourceType, args.scope, candidates);
      }
      case "both": {
        const installed = yield* installedCandidates(
          trimmed,
          args.resourceType,
          args.installedGraph,
        );
        if (installed.length > 0) {
          return yield* resolveFromCandidates(trimmed, args.resourceType, "installed", installed);
        }
        const registry = yield* registryCandidates(
          trimmed,
          args.resourceType,
          args.registrySourceName,
          args.registrySources,
        );
        return yield* resolveFromCandidates(trimmed, args.resourceType, "registry", registry);
      }
    }
  });

/**
 * An unknown input stays literal for commands that own absence handling.
 * Only an established unique identity can replace it with a local name.
 */
export const resolveInstalledIdentifierNameOrInput = (args: {
  readonly input: string;
  readonly resourceType: IdentifierResourceType;
  readonly declarations?: DesiredExtensionGraphView["nodes"];
}) =>
  Effect.gen(function* () {
    const input = args.input.trim();
    const candidates =
      args.declarations === undefined
        ? yield* installedCandidates(input, args.resourceType)
        : yield* candidatesFromNodes(input, args.resourceType, args.declarations);
    if (candidates.length > 1)
      return yield* ambiguous(input, args.resourceType, "installed", candidates);
    const [match] = candidates;
    return match === undefined ? input : Option.getOrElse(match.installedName, () => match.name);
  });
