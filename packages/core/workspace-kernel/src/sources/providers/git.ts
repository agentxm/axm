/**
 * Source provider for generic git repositories.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import { NetworkDisabled } from "@agentxm/host-primitives";
import type { SourceHostProvidersService } from "../service.js";
import { makeWorkspaceObservation } from "../../operations/index.js";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Scope from "effect/Scope";

import { SourceNetworkFailure, SourceNotResolvable, type SourceError } from "../errors.js";
import {
  readCheckoutRevision,
  requireGitExecution,
  shallowClone,
  shallowFetchCommit,
} from "../git/operations.js";
import { freezeWorkspaceValue } from "../../workspace-state/index.js";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  AcceptedSourceAcquisitions,
  coalesceSuccessful,
  sharedAcquisitions,
} from "../shared-acquisitions.js";
import type { SourceHostProvider } from "@agentxm/extension-model/unstable/sources/source-host-provider";
import type { GitSource } from "@agentxm/extension-model/unstable/sources/types";
import {
  checkoutMetadata,
  discoverConventionRefs,
  type CheckoutMetadata,
} from "./convention-discovery.js";
import { selectedGitTransportFingerprint } from "../../acquisition/index.js";

interface GitCheckout {
  readonly directory: string;
  readonly metadata: CheckoutMetadata;
  readonly discoverAll: (
    subPath: Option.Option<string>,
  ) => Effect.Effect<ReadonlyArray<ExtensionRef>, SourceError>;
}

const cloneForDiscovery = (url: string, ref: Option.Option<string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const lifetime = yield* Scope.fork(yield* Scope.Scope, "sequential");
    const checkout = Effect.gen(function* () {
      const directory = yield* Effect.acquireRelease(
        fs.makeTempDirectory({ prefix: "axm-source-discovery-" }).pipe(
          Effect.mapError(
            (cause) =>
              new SourceNetworkFailure({
                detail: "Temporary source directory could not be created",
                cause,
              }),
          ),
        ),
        (directory) => fs.remove(directory, { recursive: true }).pipe(Effect.ignore),
      );
      yield* shallowClone(url, directory, Option.getOrUndefined(ref));
      const metadata = checkoutMetadata(directory);
      const discoveries = coalesceSuccessful<ReadonlyArray<ExtensionRef>>();
      const discoverAll = (subPath: Option.Option<string>) => {
        const source: GitSource = { type: "git", url: new URL(url), ref, subPath };
        const read = discoverConventionRefs(
          source,
          directory,
          { type: "*", names: [], owner: Option.none(), versionRange: Option.none() },
          { checkoutMetadata: metadata },
        ).pipe(
          Effect.map((refs) => freezeWorkspaceValue(refs)),
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, path),
        );
        return discoveries(JSON.stringify(Option.getOrNull(subPath)), read, read);
      };
      return { directory, metadata, discoverAll } satisfies GitCheckout;
    });
    return yield* checkout.pipe(
      Effect.provideService(Scope.Scope, lifetime),
      Effect.onExit((exit) => (Exit.isFailure(exit) ? Scope.close(lifetime, exit) : Effect.void)),
    );
  });

/** A selection pins a moving revision for its caller and holds the checkout until that scope closes. */
export const makeGitCheckoutSelection = Effect.gen(function* () {
  const scope = yield* Scope.Scope;
  let ports = new WeakMap<
    FileSystem.FileSystem,
    WeakMap<Path.Path, ReturnType<typeof sharedAcquisitions<GitCheckout>>>
  >();
  let active = true;
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      active = false;
      ports = new WeakMap();
    }),
  );
  return (
    url: string,
    ref: Option.Option<string>,
    checkoutPorts?: { readonly fileSystem: FileSystem.FileSystem; readonly path: Path.Path },
  ) =>
    Effect.gen(function* () {
      if (!active)
        return yield* new SourceNotResolvable({
          category: "conflict",
          detail: "The Git discovery selection has ended",
        });
      yield* requireGitExecution("clone");
      const fs = checkoutPorts?.fileSystem ?? (yield* FileSystem.FileSystem);
      const path = checkoutPorts?.path ?? (yield* Path.Path);
      const acquire = cloneForDiscovery(url, ref).pipe(
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.provideService(Path.Path, path),
      );
      let paths = ports.get(fs);
      if (paths === undefined) {
        paths = new WeakMap();
        ports.set(fs, paths);
      }
      let shared = paths.get(path);
      if (shared === undefined) {
        shared = sharedAcquisitions<GitCheckout>(scope);
        paths.set(path, shared);
      }
      return yield* shared(
        JSON.stringify([url, Option.getOrNull(ref), yield* selectedGitTransportFingerprint]),
        acquire,
      );
    });
});

class GitDiscoveryCheckouts extends Context.Service<
  GitDiscoveryCheckouts,
  Effect.Success<typeof makeGitCheckoutSelection>
>()("@agentxm/workspace-kernel/sources/providers/git/GitDiscoveryCheckouts") {}

// Explicit selections can span questions, planning and nested scopes. Ordinary reads
// automatically share inside the current segment and keep resources in the caller's Scope.
const checkoutSelection = makeWorkspaceObservation<
  Effect.Success<typeof makeGitCheckoutSelection>,
  never,
  Scope.Scope
>("documents");
const selectedCheckout = Effect.gen(function* () {
  const explicit = yield* Effect.serviceOption(GitDiscoveryCheckouts);
  return Option.isSome(explicit)
    ? explicit.value
    : yield* checkoutSelection(yield* Scope.Scope, makeGitCheckoutSelection);
});

export const acquireGitDiscoveryCheckout = (url: string, ref: Option.Option<string>) =>
  Effect.flatMap(selectedCheckout, (select) => select(url, ref));

/** Select sharing in the caller's workspace before the provider supplies its bound transport ports. */
export const withBoundGitCheckouts =
  (fileSystem: FileSystem.FileSystem, path: Path.Path) =>
  <A, E, R>(body: Effect.Effect<A, E, R>) =>
    Effect.provideServiceEffect(
      body,
      GitDiscoveryCheckouts,
      selectedCheckout.pipe(
        Effect.map(
          (select) => (url: string, ref: Option.Option<string>) =>
            select(url, ref, { fileSystem, path }),
        ),
      ),
    );

/** Keep one pinned checkout while the locator passes its selected components to planning. */
export const pinGitLocatorSelection = (providers: SourceHostProvidersService) =>
  Effect.map(makeGitCheckoutSelection, (select): SourceHostProvidersService => ({
    ...providers,
    find: (source, options, accepted) => {
      if (source.type !== "git" || accepted !== undefined)
        return providers.find(source, options, accepted);
      return Effect.flatMap(NetworkDisabled, (offline) =>
        offline
          ? providers.find(source, options)
          : providers
              .find(source, {
                type: "*",
                names: [],
                owner: Option.none(),
                versionRange: Option.none(),
              })
              .pipe(
                Effect.provideService(GitDiscoveryCheckouts, select),
                Effect.map((refs) =>
                  refs.filter(
                    (ref) =>
                      (options.type === "*" || ref.type === options.type) &&
                      (options.names.length === 0 || options.names.includes(ref.name)) &&
                      (Option.isNone(options.owner) || ref.owner === options.owner.value),
                  ),
                ),
              ),
      );
    },
  }));

export const withSharedGitDiscoveryCheckouts = <A, E, R>(body: Effect.Effect<A, E, R>) =>
  Effect.provideServiceEffect(body, GitDiscoveryCheckouts, makeGitCheckoutSelection);

/**
 * Source host provider for generic git URLs.
 *
 * Self-describing — no host config needed.
 * `match` returns true for git://, ssh://, and git@... URL schemes.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const createGitSourceHostProvider = (): SourceHostProvider<
  GitSource,
  FileSystem.FileSystem | Path.Path | Scope.Scope,
  SourceError
> => ({
  type: "git",

  match: (url: URL) =>
    Effect.succeed(
      url.protocol === "git:" || url.protocol === "ssh:" || url.href.startsWith("git@"),
    ),

  find: (source, options) =>
    Effect.gen(function* () {
      const checkout = yield* acquireGitDiscoveryCheckout(source.url.href, source.ref);
      if (options.type === "*" && options.names.length === 0 && Option.isNone(options.owner))
        return yield* checkout.discoverAll(source.subPath);
      return yield* discoverConventionRefs(source, checkout.directory, options, {
        checkoutMetadata: checkout.metadata,
      });
    }),

  fetch: (source, ref) => {
    if (ref.refType !== "git-hosted") {
      return Effect.fail(
        new SourceNetworkFailure({
          detail: "Expected ref with location for git source, but none was provided",
        }),
      );
    }
    return Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* requireGitExecution("fetch-commit");
      const fetchCommit = Effect.gen(function* () {
        const directory = yield* Effect.acquireRelease(
          fs.makeTempDirectory({ prefix: "axm-source-commit-" }).pipe(
            Effect.mapError(
              (cause) =>
                new SourceNetworkFailure({
                  detail: `Temporary directory for ${source.url.href} at ${ref.gitCommitSha} could not be created`,
                  cause,
                }),
            ),
          ),
          (created) => fs.remove(created, { recursive: true }).pipe(Effect.ignore),
        );
        yield* shallowFetchCommit(source.url.href, directory, ref.gitCommitSha);
        return directory;
      });
      const shared = yield* Effect.serviceOption(AcceptedSourceAcquisitions);
      // The commit is content-addressed; its tree is checked per package below.
      const tempDir = Option.isSome(shared)
        ? yield* shared.value.acquire(
            JSON.stringify([
              "git",
              source.url.href,
              yield* selectedGitTransportFingerprint,
              ref.gitCommitSha,
            ]),
            fetchCommit,
          )
        : yield* fetchCommit;
      const sourcePath = ref.sourcePath ?? ".";
      const packagePath = ref.distribution?.packageRoot ?? sourcePath;
      const revision = yield* readCheckoutRevision(tempDir, packagePath);
      if (revision.gitTreeSha !== ref.gitTreeSha || revision.gitCommitSha !== ref.gitCommitSha) {
        return yield* new SourceNotResolvable({
          category: "conflict",
          detail: `Fetched Git content for ${source.url.href} at ${ref.gitCommitSha} did not match the accepted commit and tree`,
        });
      }
      return {
        directory: sourcePath === "." ? tempDir : path.join(tempDir, sourcePath),
        scratchRoot: tempDir,
        publicationBoundaryRoot: tempDir,
        ...(ref.distribution === undefined
          ? {}
          : {
              packageDirectory: path.join(tempDir, packagePath),
              componentPath: ref.distribution.componentPath,
            }),
      };
    });
  },
});
