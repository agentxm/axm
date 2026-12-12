import {
  RegistryClientFactory,
  VerifiedArchive,
  RegistryOperationFailed,
  type RegistryClient,
  type GetExtensionPackageArgs,
} from "@agentxm/registry-client";
import { NetworkDisabled } from "@agentxm/host-primitives";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { extractExternalArchive, sourceRefContentKey } from "../../../acquisition/index.js";
import {
  observationInputIdentity,
  type AcceptedContentObservation,
} from "../../../operations/index.js";
import {
  currentWorkspaceReadPhase,
  makePreparationResource,
} from "../../../workspace-state/index.js";
import { SourceNetworkFailure, SourceNotResolvable } from "../../errors.js";
import {
  coalesceSuccessful,
  sharedAcquisitions,
  acquireArchiveDirectory,
} from "../../shared-acquisitions.js";
import { RegistryContentAccess } from "./content-access.js";

const unpack = Effect.fnUntraced(function* (archiveBytes: Uint8Array) {
  const fs = yield* FileSystem.FileSystem;
  const tmpDir = yield* Effect.acquireRelease(
    fs.makeTempDirectory({ prefix: "axm-registry-package-" }).pipe(
      Effect.mapError(
        (e) =>
          new SourceNetworkFailure({
            detail: "Temporary source directory could not be created",
            cause: e,
          }),
      ),
    ),
    (dir) => fs.remove(dir, { recursive: true }).pipe(Effect.ignore),
  );

  yield* extractExternalArchive(archiveBytes, "zip", tmpDir).pipe(
    Effect.mapError(
      (cause) =>
        new SourceNotResolvable({
          category: "validation",
          detail: "Registry archive cannot be materialized safely",
          cause,
        }),
    ),
  );

  return tmpDir;
});

export const extractRegistryArchive = (bytes: Uint8Array) => acquireArchiveDirectory(unpack(bytes));

const packages = makePreparationResource((scope) => ({
  extractOnce: sharedAcquisitions<string>(scope),
  inspectOnce: coalesceSuccessful<string>(),
}));

/** Only the private tree spans the operation. Eligibility ends with the current observation.
 * An admitted reader always runs inside its own callback and verifies the delivered bytes. */
export const registryPackageDirectory = Effect.fnUntraced(function* (
  client: RegistryClient,
  ref: Extract<ExtensionRef, { refType: "registry" }>,
  args: GetExtensionPackageArgs,
  accepted?: ReadonlyArray<AcceptedContentObservation>,
) {
  const admitted = yield* Effect.serviceOption(RegistryContentAccess);
  const read = Effect.gen(function* () {
    const { archive, verified, warnings } = yield* Option.isNone(admitted)
      ? client.getExtensionPackage(args)
      : args.exact === undefined
        ? Effect.fail(
            new SourceNotResolvable({
              category: "conflict",
              detail: "Admitted Registry content requires an exact accepted identity.",
            }),
          )
        : admitted.value.read(ref, args);
    for (const warning of warnings ?? []) yield* Effect.logWarning(warning);
    if (
      args.exact !== undefined &&
      verified?.covers(archive, args.exact.integrity) !== true &&
      Option.isNone(yield* VerifiedArchive.check(archive, args.exact.integrity))
    )
      return yield* new SourceNetworkFailure({
        detail: `Integrity mismatch for ${ref.type}:${ref.name}@${ref.version}`,
      });
    return archive;
  });
  const fetch = Effect.flatMap(read, extractRegistryArchive);
  const shared = yield* packages;
  if (!shared || args.exact === undefined || (yield* NetworkDisabled)) return yield* fetch;

  const endpoint = ref.source.location;
  const factory = Option.getOrUndefined(yield* Effect.serviceOption(RegistryClientFactory));
  const authority = factory && (yield* factory.authorityContext(endpoint));
  const contentKey = sourceRefContentKey(ref);
  const retained = accepted?.find(
    ({ type, name, usable }) =>
      type === ref.type && name === extensionRefName(ref) && usable?.contentKey === contentKey,
  )?.usable?.path;
  const key = JSON.stringify([
    observationInputIdentity(yield* FileSystem.FileSystem),
    observationInputIdentity(factory ?? client),
    authority?.id,
    authority?.generation,
    contentKey,
  ]);
  const lookup = Effect.gen(function* () {
    let acquired = false;
    const directory =
      retained ??
      (yield* shared.extractOnce(
        key,
        fetch.pipe(
          Effect.withSpan("Registry.acquirePlanningPackage"),
          Effect.tap(() =>
            Effect.sync(() => {
              acquired = true;
            }),
          ),
        ),
      ));
    if (!acquired) {
      const results = yield* client
        .validateExtensionAccessBatch([args])
        .pipe(Effect.withSpan("Registry.confirmPlanningPackage"));
      if (results.length !== 1 || !results[0])
        return yield* new RegistryOperationFailed({
          category: "internal",
          detail: "Registry did not return the requested package admission.",
        });
      if (Result.isFailure(results[0])) return yield* Effect.fail(results[0].failure);
    }
    return directory;
  });
  const phase = yield* currentWorkspaceReadPhase;
  const directory =
    Option.isSome(admitted) || (ref.lifecycleWarnings?.length ?? 0) > 0
      ? yield* shared.extractOnce(key, extractRegistryArchive(yield* read))
      : // A workspace root must never enter either private archive table.
        retained === undefined && phase?.isActive()
        ? yield* shared.inspectOnce(
            JSON.stringify([observationInputIdentity(phase), key]),
            lookup,
            lookup,
          )
        : yield* lookup;
  if (factory && authority) {
    const current = yield* factory.authorityContext(endpoint);
    if (current.id !== authority.id || current.generation !== authority.generation)
      return yield* new RegistryOperationFailed({
        category: "conflict",
        detail: "Registry authorization changed during package inspection.",
      });
  }
  return directory;
});
