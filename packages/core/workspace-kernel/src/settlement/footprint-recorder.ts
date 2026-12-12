/**
 * Footprint recorder — observed durable changes.
 *
 * The layers that touch durable state record what they actually committed,
 * removed, or restored here; the operation resolution's footprint is these
 * observations, not planner-claimed artifact paths. Recording is a no-op when
 * no recorder is provided, so the writers stay usable outside an operation
 * boundary; reading requires the recorder, because only an operation
 * boundary has a footprint to report.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { selectedPublicationDigests, type ContainerIdentity } from "../locations/index.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as FileSystem from "effect/FileSystem";
import * as Ref from "effect/Ref";
import * as ServiceMap from "effect/Context";
import { isRelativeWithin, type FilePublication } from "@agentxm/host-primitives";
import {
  CurrentWorkspaceTransaction,
  observeWorkspacePostimage,
  protectWorkspacePathObserving,
  recordWorkspacePostimage,
  recordWorkspaceFilePostimage,
  recordWorkspaceDirectoryCreation,
} from "./context.js";
import { equalPathStates, regularDirectoryContents } from "./path-state.js";

export interface FootprintObservation {
  /** Absolute path of the durable change. */
  readonly path: string;
  readonly change: "created" | "modified" | "removed" | "restored";
}

export class FootprintRecorder extends ServiceMap.Service<
  FootprintRecorder,
  { readonly ref: Ref.Ref<ReadonlyArray<FootprintObservation>> }
>()("@agentxm/workspace-kernel/settlement/footprint-recorder/FootprintRecorder") {}

export const appendFootprint = (observation: FootprintObservation) =>
  Effect.gen(function* () {
    const recorder = yield* Effect.serviceOption(FootprintRecorder);
    if (Option.isSome(recorder))
      yield* Ref.update(recorder.value.ref, (entries) => [...entries, observation]);
  });

/** Record one observed durable change. No-op without a recorder. */
export const recordFootprint = Effect.fnUntraced(function* (observation: FootprintObservation) {
  if (observation.change !== "restored") yield* recordWorkspacePostimage(observation.path);
  yield* appendFootprint(observation);
});

/** Only this mkdir's observed empty inode can authorize rollback. */
export const recordCreatedDirectory = (identity: ContainerIdentity) =>
  recordWorkspaceDirectoryCreation(identity).pipe(
    Effect.andThen(appendFootprint({ path: identity.physicalPath, change: "created" })),
  );

/** A file change must match the producer's identity and full bytes before recording. */
export const recordFilePublication = (
  observation: FootprintObservation,
  publication: FilePublication,
) =>
  recordWorkspaceFilePostimage(observation.path, publication).pipe(
    Effect.andThen(appendFootprint(observation)),
  );

/** Only these independently read regular package members are handed to later consumers. */
export interface DirectoryPublicationReadback {
  readonly bytes?: ReadonlyArray<string>;
  readonly textDigests?: ReadonlyArray<string>;
}

/**
 * Project the rollback journal's independently admitted pre- and postimages into the
 * package footprint. Equal bytes without a strictly valid package tree still count as
 * modified. A link, alternate filesystem, or uncovered tree keeps the strict comparison.
 */
export const prepareDirectoryPublication = <E, R>(
  target: string,
  exists: Effect.Effect<boolean, E, R>,
  strictIntegrity: Effect.Effect<Option.Option<string>, never, R>,
  validRegularPaths: (names: Iterable<string>) => boolean,
  readback?: DirectoryPublicationReadback,
) =>
  Effect.gen(function* () {
    const protection = yield* protectWorkspacePathObserving(target);
    const present = yield* exists;
    const recorder = yield* Effect.serviceOption(FootprintRecorder);
    const transaction = yield* CurrentWorkspaceTransaction;
    const samePorts =
      Option.isSome(transaction) &&
      transaction.value.fs === (yield* FileSystem.FileSystem) &&
      transaction.value.path === (yield* Path.Path);
    const before =
      samePorts && present
        ? Option.flatMap(protection, ({ state }) => regularDirectoryContents(state))
        : Option.none();
    const priorIntegrity =
      present && Option.isSome(recorder) && Option.isNone(before)
        ? yield* strictIntegrity
        : Option.none();
    const published = Effect.gen(function* () {
      const files = new Map<string, Uint8Array>();
      const bytesWanted = samePorts && readback?.bytes ? new Set(readback.bytes) : undefined;
      const textWanted =
        samePorts && readback?.textDigests ? new Set(readback.textDigests) : undefined;
      const publicationDigests = textWanted
        ? yield* selectedPublicationDigests(yield* FileSystem.FileSystem)
        : undefined;
      const path = yield* Path.Path;
      const postimage = yield* observeWorkspacePostimage(
        target,
        !bytesWanted && !textWanted
          ? undefined
          : (relative, bytes, digest) => {
              if (bytesWanted?.has(relative)) files.set(relative, Uint8Array.from(bytes));
              if (textWanted?.has(relative))
                publicationDigests?.(path.join(target, relative), bytes, digest);
            },
      ).pipe(Effect.withSpan("axm.publish.directory-readback"));
      if (Option.isNone(recorder)) return files;
      if (present) {
        if (Option.isSome(before)) {
          const after = Option.flatMap(postimage, regularDirectoryContents);
          if (
            Option.isSome(after) &&
            equalPathStates(before.value, after.value) &&
            validRegularPaths(after.value.keys())
          )
            return files;
        } else if (Option.isSome(priorIntegrity)) {
          const next = yield* strictIntegrity;
          if (Option.isSome(next) && next.value === priorIntegrity.value) return files;
        }
      }
      yield* appendFootprint({ path: target, change: present ? "modified" : "created" });
      return files;
    });
    return { present, published };
  });

/** Every durable change observed so far by the operation's recorder. */
export const readFootprint: Effect.Effect<
  ReadonlyArray<FootprintObservation>,
  never,
  FootprintRecorder
> = Effect.flatMap(FootprintRecorder, (service) => Ref.get(service.ref));

/**
 * The footprint reports durable workspace changes; scratch outside the
 * workspace base (scoped temporary staging) is removed with the invocation
 * and is not one. Relative paths are taken to be workspace-relative already.
 */
export const isWorkspaceFootprint =
  (path: Path.Path, baseDir: string) =>
  (observation: FootprintObservation): boolean =>
    isRelativeWithin(
      path,
      path.isAbsolute(observation.path)
        ? path.relative(baseDir, observation.path)
        : observation.path,
    );

/** Allocate an empty recorder so each operation collects its own filesystem observations. */
export const makeFootprintRecorder: Effect.Effect<
  ServiceMap.Service.Shape<typeof FootprintRecorder>
> = Ref.make<ReadonlyArray<FootprintObservation>>([]).pipe(Effect.map((ref) => ({ ref })));
