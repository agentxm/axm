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
import * as Schema from "effect/Schema";
import { GitObjectIdSchema } from "@agentxm/extension-model/unstable/sources/types";

import {
  GitOperationFailed,
  SourceNetworkFailure,
  SourceNotResolvable,
  type SourceError,
} from "../errors.js";
import { readCheckoutRevision, requireGitExecution, shallowClone } from "../git/operations.js";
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
    source: GitSource,
  ) => Effect.Effect<ReadonlyArray<ExtensionRef>, SourceError>;
}

const cloneForDiscovery = (
  url: string,
  ref: Option.Option<string>,
  remember: (commit: string, checkout: GitCheckout) => void,
) =>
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
      const readMetadata = checkoutMetadata(directory);
      const metadata: CheckoutMetadata = (packageDirectory) =>
        readMetadata(packageDirectory).pipe(
          Effect.tap(({ gitCommitSha }) => Effect.sync(() => remember(gitCommitSha, acquired))),
        );
      const discoveries = coalesceSuccessful<ReadonlyArray<ExtensionRef>>();
      const discoverAll = (source: GitSource) => {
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
        return discoveries(
          JSON.stringify([Option.getOrNull(source.ref), Option.getOrNull(source.subPath)]),
          read,
          read,
        );
      };
      const acquired: GitCheckout = { directory, metadata, discoverAll };
      return acquired;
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
    WeakMap<
      Path.Path,
      {
        readonly acquire: ReturnType<typeof sharedAcquisitions<GitCheckout>>;
        readonly commits: Map<string, GitCheckout>;
      }
    >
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
      let paths = ports.get(fs);
      if (paths === undefined) {
        paths = new WeakMap();
        ports.set(fs, paths);
      }
      let shared = paths.get(path);
      if (shared === undefined) {
        shared = { acquire: sharedAcquisitions<GitCheckout>(scope), commits: new Map() };
        paths.set(path, shared);
      }
      const { acquire, commits } = shared;
      const transport = yield* selectedGitTransportFingerprint;
      const key = (revision: string | null) => JSON.stringify([url, transport, revision]);
      const requested = key(Option.getOrNull(ref));
      const pinned = commits.get(requested);
      if (pinned !== undefined) return pinned;
      return yield* acquire(
        requested,
        cloneForDiscovery(url, ref, (commit, checkout) => commits.set(key(commit), checkout)).pipe(
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, path),
        ),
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

/** Consume the advertised commit without resolving the moving selector again.
 * Discovery still describes the declared source, including its branch and package path. */
export const atAdvertisedGitRevision = <A, E, R>(
  source: GitSource,
  commit: string,
  read: Effect.Effect<A, E, R>,
): Effect.Effect<Effect.Effect<A, E, R | Scope.Scope>> =>
  Effect.gen(function* () {
    const transport = yield* selectedGitTransportFingerprint;
    return Effect.provideServiceEffect(
      read,
      GitDiscoveryCheckouts,
      selectedCheckout.pipe(
        Effect.map(
          (select) => (url, ref, ports) =>
            url === source.url.href && Option.getOrNull(ref) === Option.getOrNull(source.ref)
              ? Effect.flatMap(selectedGitTransportFingerprint, (current) =>
                  select(url, current === transport ? Option.some(commit) : ref, ports),
                )
              : select(url, ref, ports),
        ),
      ),
    );
  });

/** Keep one pinned checkout while the locator passes its selected components to planning. */
export const pinGitLocatorSelection = (providers: SourceHostProvidersService) =>
  Effect.map(inheritOrMakeSelection, (select): SourceHostProvidersService => ({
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

const inheritOrMakeSelection = Effect.flatMap(
  Effect.serviceOption(GitDiscoveryCheckouts),
  Option.match({ onSome: Effect.succeed, onNone: () => makeGitCheckoutSelection }),
);

/**
 * Reuse Git discovery checkouts for the caller's scope while preserving the wrapped program's
 * errors.
 */
export const withSharedGitDiscoveryCheckouts = <A, E, R>(
  body: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R | Scope.Scope> =>
  Effect.provideServiceEffect(body, GitDiscoveryCheckouts, inheritOrMakeSelection);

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
        return yield* checkout.discoverAll(source);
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
      const path = yield* Path.Path;
      yield* requireGitExecution("fetch-commit");
      if (!Schema.is(GitObjectIdSchema)(ref.gitCommitSha))
        return yield* new GitOperationFailed({
          operation: "fetch-commit",
          detail: "The accepted Git commit is not an object ID.",
        });
      const fetchCommit = acquireGitDiscoveryCheckout(
        source.url.href,
        Option.some(ref.gitCommitSha),
      ).pipe(Effect.map(({ directory }) => directory));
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
