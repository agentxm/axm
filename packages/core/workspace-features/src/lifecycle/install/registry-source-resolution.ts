/**
 * Which configured registry supplies a skill or subagent named without one.
 *
 * An unqualified locator uses the effective default registry. A named
 * request with one bound host only needs a probe for fresh discovery.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import type * as Config from "effect/Config";
import * as Option from "effect/Option";

import type {
  ExtensionName,
  ExtensionType,
  Handle,
} from "@agentxm/extension-model/unstable/extensions";
import type { RegistrySource } from "@agentxm/extension-model/unstable/sources/types";
import { RegistryClientFactory } from "@agentxm/registry-client";
import {
  registryLoginSuggestions,
  resolveIdentifier,
  sourceResolutionFailureCategory,
  type RegistryLookupProbe,
  type SourceResolutionFailure,
  WorkspaceCatalog,
} from "@agentxm/workspace-kernel/sources";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import { SettingsReader } from "@agentxm/workspace-kernel/workspace-state";

import { installRefused, type OperationRefused } from "@agentxm/workspace-kernel/operations";
import {
  sourceResolutionFailureDetail,
  sourceResolutionRefused,
} from "@agentxm/workspace-kernel/reconciliation";

type RegistrySourceProbeRequirements = SettingsReader | RegistryClientFactory;

type DefaultRegistrySourceResolutionRequirements =
  RegistrySourceProbeRequirements | WorkspaceCatalog;

/** How to declare a registry when none is configured for the requested owner. */
const ADD_REGISTRY_SOURCE: SuggestedAction = {
  description: "Add a registry under `sources` in workspace settings",
  cmd: "axm help settings",
};

/** The two types whose bare names are resolved against configured registries. */
export type InstallableRegistryType = Extract<ExtensionType, "skill" | "subagent">;

export interface RegistryResolutionOptions {
  readonly onRegistryProbe: (probe: RegistryLookupProbe) => void;
}

const summarizeLookupFailure = (error: SourceResolutionFailure): string =>
  `${sourceResolutionFailureDetail(error)} (${sourceResolutionFailureCategory(error)})`;

const extensionLabel = (type: InstallableRegistryType): string =>
  type === "skill" ? "Skill" : "Subagent";

const qualifiedExtension = (type: InstallableRegistryType, owner: Handle, name: string): string =>
  `${owner}/${type === "skill" ? "skills" : "subagents"}/${name}`;

const explicitSourceSuggestion = (type: InstallableRegistryType): string =>
  `Verify the owner/${type} name, or install with an explicit source like github:owner/repo`;

/** Which configured registry to probe, for which extension. */
export interface ConfiguredRegistryLookup {
  /** The source the locator spells; unbound input probes the effective default Registry. */
  readonly sourceName: Option.Option<string>;
  readonly owner: Handle;
  readonly extensionType: InstallableRegistryType;
  readonly extensionName: Option.Option<ExtensionName>;
  readonly options: Option.Option<RegistryResolutionOptions>;
}

export interface BoundRegistryLookup {
  readonly source: RegistrySource;
  readonly probe: ReturnType<typeof probeConfiguredRegistrySource>;
}

/** Bind the requested Registry before looking up a package on it. */
export const resolveConfiguredRegistrySource: (
  args: ConfiguredRegistryLookup,
) => Effect.Effect<
  RegistrySource | BoundRegistryLookup,
  OperationRefused | Config.ConfigError,
  RegistrySourceProbeRequirements
> = Effect.fnUntraced(function* (args: ConfiguredRegistryLookup) {
  const settings = yield* SettingsReader;
  const { sourceName } = yield* settings.bindRegistrySource(args).pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "internal",
        detail: "The default registry could not be read",
        cause,
      }),
    ),
  );
  const registrySources = (yield* settings.registrySourceHosts.pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "internal",
        detail: `Failed to read configured registry sources for owner "${args.owner}"`,
        recover: "Check that your workspace settings file is valid and accessible",
        cause,
      }),
    ),
  ))
    .filter((source) => source.name === sourceName)
    .map(({ name, location }): RegistrySource => ({
      type: "registry",
      name,
      location,
      owner: Option.some(args.owner),
    }));

  const [source] = registrySources;
  if (source === undefined) {
    return yield* installRefused({
      category: "not_found",
      detail: `No registry source is configured for owner "${args.owner}"`,
      recover: `Add a registry source for owner "${args.owner}"`,
      ...(ADD_REGISTRY_SOURCE.cmd === undefined ? {} : { cmd: ADD_REGISTRY_SOURCE.cmd }),
    });
  }

  const probe = probeConfiguredRegistrySource(args, registrySources);
  if (registrySources.length === 1 && Option.isSome(args.extensionName)) {
    return { source, probe };
  }
  return yield* probe;
});

const probeConfiguredRegistrySource = Effect.fnUntraced(function* (
  args: ConfiguredRegistryLookup,
  registrySources: ReadonlyArray<RegistrySource>,
) {
  const registryClients = yield* RegistryClientFactory;
  for (const registrySource of registrySources) {
    const client = yield* registryClients.forEndpoint(registrySource.location);
    const matchResult = yield* Option.match(args.extensionName, {
      onNone: () => client.ownerExists(args.owner),
      onSome: (name) =>
        client.extensionExists({ owner: args.owner, type: args.extensionType, name }),
    }).pipe(Effect.result);

    if (matchResult._tag === "Failure") {
      if (Option.isSome(args.options)) {
        args.options.value.onRegistryProbe({
          location: registrySource.location.href,
          outcome: "error",
          reason: Option.some(summarizeLookupFailure(matchResult.failure)),
        });
      }
      // A failed probe never established that the extension was absent.
      return yield* sourceResolutionRefused(matchResult.failure);
    }

    if (matchResult.success.exists) {
      if (Option.isSome(args.options)) {
        args.options.value.onRegistryProbe({
          location: registrySource.location.href,
          outcome: "matched",
          reason: Option.none<string>(),
        });
      }
      return registrySource;
    }

    if (Option.isSome(args.options)) {
      args.options.value.onRegistryProbe({
        location: registrySource.location.href,
        outcome: "not-found",
        reason: Option.none<string>(),
      });
    }
  }

  const loginSuggestions = yield* registryLoginSuggestions(
    registrySources.map((source) => source.location),
  );
  if (Option.isSome(args.extensionName)) {
    return yield* installRefused({
      category: "not_found",
      detail: `${extensionLabel(args.extensionType)} "${qualifiedExtension(args.extensionType, args.owner, args.extensionName.value)}" was not found in configured registries`,
      recover: explicitSourceSuggestion(args.extensionType),
      suggestions: loginSuggestions,
    });
  }

  return yield* installRefused({
    category: "not_found",
    detail: `None of the configured registry sources contain owner "${args.owner}"`,
    recover: `Verify the owner name is correct, or add a registry that hosts "${args.owner}"`,
    suggestions: loginSuggestions,
  });
});

/** Which bare name to resolve against the default registry. */
interface DefaultRegistryLookup {
  readonly name: string;
  readonly extensionType: InstallableRegistryType;
  readonly options: Option.Option<RegistryResolutionOptions>;
}

type ConfiguredDefaultRegistrySourceByNameResolver = (
  args: DefaultRegistryLookup,
) => Effect.Effect<
  RegistrySource,
  OperationRefused | Config.ConfigError,
  DefaultRegistrySourceResolutionRequirements
>;

/** Resolve a bare name against the effective default registry and configured owner. */
export const resolveDefaultRegistrySourceByName: ConfiguredDefaultRegistrySourceByNameResolver =
  Effect.fnUntraced(function* (args: DefaultRegistryLookup) {
    const settings = yield* SettingsReader;
    const label = extensionLabel(args.extensionType);
    const defaultRegistryName = yield* settings.defaultRegistry.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "internal",
          detail: "The default registry could not be read",
          cause,
        }),
      ),
    );
    const registryHosts = (yield* settings.registrySourceHosts.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "internal",
          detail: "Configured registry sources could not be read",
          cause,
        }),
      ),
    )).filter((source) => source.name === defaultRegistryName);

    if (registryHosts.length === 0) {
      return yield* installRefused({
        category: "not_found",
        detail: `${label} "${args.name}" could not be looked up (no registry sources)`,
        suggestions: [ADD_REGISTRY_SOURCE],
      });
    }

    const maybeOwner = yield* settings.owner.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "internal",
          detail: "Configured workspace owner could not be read",
          cause,
        }),
      ),
    );
    const loginSuggestions = registryLoginSuggestions(
      registryHosts.map((source) => source.location),
    );
    const lookup = yield* Effect.scoped(
      resolveIdentifier({
        input: args.name,
        resourceType: args.extensionType,
        scope: "registry",
        registrySourceName: defaultRegistryName,
      }),
    ).pipe(Effect.result);
    if (lookup._tag === "Failure") {
      const failure = lookup.failure;
      if (failure._tag === "ConfigError") return yield* Effect.fail(failure);
      if (sourceResolutionFailureCategory(failure) !== "not_found") {
        return yield* sourceResolutionRefused(failure);
      }
      const detail = Option.match(maybeOwner, {
        onNone: () => `${label} "${args.name}" could not be looked up (no default owner)`,
        onSome: (owner) =>
          `${label} "${qualifiedExtension(args.extensionType, owner, args.name)}" was not found in configured registries`,
      });
      return yield* installRefused({
        category: "not_found",
        detail,
        suggestions: [
          { description: explicitSourceSuggestion(args.extensionType) },
          ...(yield* loginSuggestions),
        ],
        cause: failure,
      });
    }
    const resolved = lookup.success;
    const resolvedOwner = Option.getOrUndefined(resolved.owner);
    if (resolvedOwner === undefined) {
      return yield* installRefused({
        category: "not_found",
        detail: `${label} "${args.name}" was not found in configured registries`,
        suggestions: [
          { description: explicitSourceSuggestion(args.extensionType) },
          ...(yield* loginSuggestions),
        ],
      });
    }

    const defaultRegistry = registryHosts[0];
    if (defaultRegistry === undefined) {
      return yield* installRefused({
        category: "not_found",
        detail: `${label} "${args.name}" could not be looked up (no registry sources)`,
      });
    }

    if (Option.isSome(args.options)) {
      args.options.value.onRegistryProbe({
        location: Option.getOrElse(
          Option.map(resolved.registryLocation, (location) => location.href),
          () => defaultRegistry.location.href,
        ),
        outcome: "matched",
        reason: Option.none<string>(),
      });
    }

    return {
      type: "registry" as const,
      name: defaultRegistry.name,
      location: Option.getOrElse(resolved.registryLocation, () => defaultRegistry.location),
      owner: Option.some(resolvedOwner),
    } satisfies RegistrySource;
  });
