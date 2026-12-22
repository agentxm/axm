/**
 * A typed update selects direct settings declarations before the planner
 * expands a package's shared owners and dependencies.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  extensionTypeSentenceLabels,
  extensionTypePluralSentenceLabels,
  parseExtensionFqnParts,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions";
import { expandGlobs } from "@agentxm/extension-model/unstable/extensions/name-patterns";
import { parseInputPattern } from "@agentxm/extension-model/unstable/sources/parser";
import { gitRepositoryKey } from "@agentxm/extension-model/unstable/sources/forge-grammar";
import type {
  PackageSource,
  GitSource,
  HttpSource,
  LocalSource,
} from "@agentxm/extension-model/unstable/sources/types";
import {
  SourceSyntaxInvalid,
  SourceHostNotConfigured,
  resolveExternalLocator,
  resolveInstalledIdentifierNameOrInput,
  WorkspaceCatalog,
} from "@agentxm/workspace-kernel/sources";
import {
  DesiredStateReader,
  sameSourceIdentity,
  bindRegistrySource,
  type DesiredNodeIdentity,
  type DesiredExtensionNode,
} from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceUpdatableType } from "./configured.js";

/** What one `<type> update` invocation asked for, before it is resolved. */
export interface ConfiguredUpdateSelector {
  readonly resourceType: WorkspaceUpdatableType;
  /** An exact source locator, never an installed-name selector. */
  readonly source: Option.Option<string>;
  /** Repeated positional names; exact names or globs over installed names. */
  readonly nameFilters: ReadonlyArray<string>;
}

/** What a selector resolved to. */
type ConfiguredUpdateSelection =
  /** No selector was given: every configured entry of the type is in scope. */
  | { readonly _tag: "All" }
  /** The selector matched these installed names. */
  | {
      readonly _tag: "Names";
      readonly names: ReadonlyArray<string>;
      readonly inlineConnections?: ReadonlyArray<string>;
    }
  /** The selector matched nothing, and this says which selector and why. */
  | { readonly _tag: "NoMatch"; readonly message: string };

type ExternalSource = PackageSource | GitSource | HttpSource | LocalSource;

/** Omitted fields select every declared view of the specified repository or archive. */
const matchesExternal = (
  requested: ExternalSource,
  resolvePath: (value: string) => string,
): ((declared: ExternalSource) => boolean) => {
  switch (requested.type) {
    case "git": {
      const origin = gitRepositoryKey(requested.url);
      return (declared) =>
        declared.type === "git" &&
        gitRepositoryKey(declared.url) === origin &&
        (Option.isNone(requested.ref) || Option.contains(declared.ref, requested.ref.value)) &&
        (Option.isNone(requested.subPath) ||
          Option.contains(declared.subPath, requested.subPath.value));
    }
    case "package":
      return (declared) =>
        declared.type === "package" &&
        requested.ecosystem === declared.ecosystem &&
        requested.key === declared.key &&
        requested.path === declared.path &&
        (requested.identity === undefined || requested.identity === declared.identity);
    case "http":
      return (declared) =>
        declared.type === "http" &&
        requested.url.href === declared.url.href &&
        (requested.entry === undefined || requested.entry === declared.entry);
    case "local": {
      const target = resolvePath(requested.path);
      return (declared) => declared.type === "local" && resolvePath(declared.path) === target;
    }
  }
};

/** Bind the selector once to the same Registry and path context as the declarations. */
const sourcePredicate = Effect.fnUntraced(function* (
  value: string,
  type: WorkspaceUpdatableType,
  inputs: Effect.Success<typeof DesiredStateReader.evaluation>["inputs"],
) {
  const invalid = new SourceSyntaxInvalid({
    detail: `--source requires an exact ${extensionTypeSentenceLabels[type]} source locator. Supply local names and globs as positional arguments.`,
  });
  const parsed = parseInputPattern(value.trim());
  if (Option.isNone(parsed)) return yield* invalid;
  const { pattern } = parsed.value;
  switch (pattern.pattern) {
    case "name-input":
    case "glob-input":
      return yield* invalid;
    case "workspace-pattern-input": {
      if (pattern.type !== type) return yield* invalid;
      const fqn = `${pattern.owner}/${toExtensionTypePlural(type)}/${pattern.name}`;
      return (identity: DesiredNodeIdentity) =>
        Effect.succeed(sameSourceIdentity(identity, { authority: "workspace", fqn }));
    }
    case "registry-pattern-input": {
      if (
        !Option.contains(pattern.type, toExtensionTypePlural(type)) ||
        Option.isNone(pattern.name) ||
        Option.isSome(pattern.versionRange)
      )
        return yield* invalid;
      const sourceName = bindRegistrySource(pattern.sourceName, inputs.defaultRegistry);
      const endpoint = inputs.registryEndpoints[sourceName];
      if (endpoint === undefined)
        return yield* new SourceHostNotConfigured({
          detail: `No Registry source named "${sourceName}" is configured`,
        });
      const fqn = `${pattern.owner}/${toExtensionTypePlural(type)}/${pattern.name.value}`;
      const selected: DesiredNodeIdentity = {
        authority: "registry",
        fqn,
        registry: { sourceName, endpoint },
      };
      return (identity: DesiredNodeIdentity) => {
        if (
          identity.authority === "registry" &&
          identity.fqn === fqn &&
          identity.registry.endpoint === undefined
        )
          return Effect.fail(
            new SourceHostNotConfigured({ detail: `The Registry for ${fqn} is not configured` }),
          );
        return Effect.succeed(sameSourceIdentity(identity, selected));
      };
    }
    default: {
      const requested = yield* resolveExternalLocator(pattern);
      const path = yield* Path.Path;
      const root = (yield* WorkspaceCatalog).workspaceRoot;
      const matches = matchesExternal(requested, (input) => path.resolve(root, input));
      const match = (locator: string) => {
        const candidate = parseInputPattern(locator);
        if (Option.isNone(candidate))
          return Effect.fail(
            new SourceSyntaxInvalid({ detail: "Invalid configured external locator" }),
          );
        const declared = candidate.value.pattern;
        switch (declared.pattern) {
          case "glob-input":
          case "name-input":
          case "workspace-pattern-input":
          case "registry-pattern-input":
            return Effect.fail(
              new SourceSyntaxInvalid({ detail: "Invalid configured external locator" }),
            );
          default:
            return Effect.map(resolveExternalLocator(declared), matches);
        }
      };
      return (identity: DesiredNodeIdentity) =>
        "locator" in identity ? match(identity.locator) : Effect.succeed(false);
    }
  }
});

export const resolveConfiguredUpdateSelection = Effect.fnUntraced(function* (
  selector: ConfiguredUpdateSelector | undefined,
) {
  if (
    selector === undefined ||
    (Option.isNone(selector.source) && selector.nameFilters.length === 0)
  ) {
    return { _tag: "All" } satisfies ConfiguredUpdateSelection;
  }
  const type = selector.resourceType;
  const { inputs, graph } = yield* DesiredStateReader.evaluation;
  const source = Option.getOrUndefined(selector.source);
  const match = source === undefined ? undefined : yield* sourcePredicate(source, type, inputs);
  const declarations: DesiredExtensionNode[] = [];
  const requestedNames = new Set(selector.nameFilters.map((input) => input.trim()));
  const inline = new Set<string>();
  for (const node of graph.nodes) {
    // Local connection names take precedence over extension identifiers. Only
    // literal selections need editing guidance, even if currently disabled.
    if (node.type === type && node.authority === "inline") {
      if (source === undefined && requestedNames.has(node.name)) inline.add(node.name);
      continue;
    }
    if (
      node.type !== type ||
      !node.enabled ||
      !node.origins.some((origin) => origin.type === "settings" && origin.enabled)
    )
      continue;
    if (match !== undefined && !(yield* match(node.identity))) continue;
    declarations.push(node);
  }
  const names = new Set(declarations.map(({ name }) => name));
  const selected = [...names].sort();
  const filters = yield* Effect.forEach(requestedNames, (input) => {
    if (
      !input ||
      ((input.includes("@") || input.includes("/")) && parseExtensionFqnParts(input)?.type !== type)
    )
      return Effect.fail(
        new SourceSyntaxInvalid({ detail: `Invalid ${type} name or glob: "${input}"` }),
      );
    if (input.includes("*") || names.has(input) || inline.has(input)) return Effect.succeed(input);
    return resolveInstalledIdentifierNameOrInput({
      input,
      resourceType: type,
      declarations,
    });
  });
  if (source !== undefined && selected.length === 0)
    return {
      _tag: "NoMatch",
      message: `No installed ${extensionTypeSentenceLabels[type]} matched "${source}" as a source.`,
    } satisfies ConfiguredUpdateSelection;
  if (filters.length === 0)
    return { _tag: "Names", names: selected } satisfies ConfiguredUpdateSelection;
  const matched = expandGlobs(filters, selected);
  if (inline.size > 0)
    return {
      _tag: "Names",
      names: matched,
      inlineConnections: [...inline],
    } satisfies ConfiguredUpdateSelection;
  if (matched.length === 0)
    return {
      _tag: "NoMatch",
      message: `No installed ${extensionTypePluralSentenceLabels[toExtensionTypePlural(type)]} match the name filter.`,
    } satisfies ConfiguredUpdateSelection;
  return { _tag: "Names", names: matched } satisfies ConfiguredUpdateSelection;
});
