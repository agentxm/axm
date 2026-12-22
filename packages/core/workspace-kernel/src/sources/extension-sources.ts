import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";

import { SourceNotResolvable, type SourceResolutionFailure } from "./errors.js";
import { acquireGitDiscoveryCheckout } from "./providers/git.js";
import type {
  GitSource,
  LocalSource,
  Source,
} from "@agentxm/extension-model/unstable/sources/types";
import { SourceHostProviders } from "./service.js";
import {
  discoverExtensions,
  inspectExtensionDirectory,
  isManifestExtension,
  type DiscoveredManifestExtension,
  type ExtensionFilter,
} from "./extension-discovery.js";

export interface ResolvedExtension extends DiscoveredManifestExtension {
  readonly origin: string;
}

export interface AcquiredExternalSource {
  readonly directory: string;
  readonly origin: string;
}

/** Discover manifest-backed extensions from a self-describing local or Git source. */
export const findLocalOrGitExtensionsFromSource = (
  source: GitSource | LocalSource,
  filter: ExtensionFilter,
): Effect.Effect<
  ReadonlyArray<ResolvedExtension>,
  SourceResolutionFailure,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const origin = source.type === "git" ? source.url.href : source.path;
    let discoveryRoot: string;
    if (source.type === "local") {
      discoveryRoot = source.path;
    } else {
      const { directory: cloneRoot } = yield* acquireGitDiscoveryCheckout(
        source.url.href,
        source.ref,
      );
      discoveryRoot = Option.match(source.subPath, {
        onNone: () => cloneRoot,
        onSome: (subPath) => path.join(cloneRoot, subPath),
      });
    }
    const extensions = yield* discoverExtensions(discoveryRoot, filter);
    return extensions.filter(isManifestExtension).map((candidate) => ({ ...candidate, origin }));
  });

/** Acquire a stable local view of a local or Git source for the current scope. */
export const acquireExternalSource = (
  source: Source,
): Effect.Effect<
  AcquiredExternalSource,
  SourceResolutionFailure,
  FileSystem.FileSystem | Path.Path | SourceHostProviders | Scope.Scope
> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const providers = yield* SourceHostProviders;
    const origin = providers.origin(source);
    switch (source.type) {
      case "local":
        return { directory: source.path, origin };
      case "git": {
        const { directory: cloneRoot } = yield* acquireGitDiscoveryCheckout(
          source.url.href,
          source.ref,
        );
        return {
          directory: Option.match(source.subPath, {
            onNone: () => cloneRoot,
            onSome: (subPath) => path.join(cloneRoot, subPath),
          }),
          origin,
        };
      }
      case "package":
      case "http":
      case "registry":
      case "workspace":
        return yield* new SourceNotResolvable({
          category: "validation",
          detail: "Native import accepts local or Git sources; use fork for managed AXM sources",
        });
    }
  });

/**
 * Discover only manifest-backed AXM extensions from a resolved source.
 *
 * Native convention discovery intentionally remains separate so callers can
 * never mistake unmanaged content for a forkable AXM extension.
 */
export const findExtensionsFromSource = (
  source: Source,
  filter: ExtensionFilter,
): Effect.Effect<
  ReadonlyArray<ResolvedExtension>,
  SourceResolutionFailure,
  FileSystem.FileSystem | Path.Path | SourceHostProviders | Scope.Scope
> =>
  Effect.gen(function* () {
    switch (source.type) {
      case "local":
      case "git":
        return yield* findLocalOrGitExtensionsFromSource(source, filter);
      case "package":
      case "http":
      case "registry": {
        const providers = yield* SourceHostProviders;
        const origin = providers.origin(source);
        const refs = yield* providers.find(source, {
          names: filter.names,
          owner: filter.owner,
          type: filter.type,
          versionRange: Option.none(),
        });
        return yield* Effect.forEach(
          refs,
          (ref) =>
            Effect.gen(function* () {
              const files = yield* providers.fetch(ref);
              const candidate = yield* inspectExtensionDirectory(
                files.directory,
                Option.none(),
                ref.type,
              );
              return { ...candidate, origin };
            }),
          { concurrency: 8 },
        );
      }
      case "workspace":
        return yield* new SourceNotResolvable({
          category: "validation",
          detail: "Workspace packages resolve from their canonical managed path",
        });
    }
  });
