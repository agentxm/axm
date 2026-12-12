/** File-specific evidence shared by independent decisions within one admitted transaction. */
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import {
  admittedFileContent,
  readSelectedFileText,
  selectedFileTextMatches,
  makeTransactionObservationTable,
} from "../../locations/index.js";
import { CurrentObservationScope } from "../../operations/index.js";

/** Phase-local ports name their physical source. A filesystem adapter can also name its
 * workspace explicitly when it opens a document directly under its writer mutex. */
export const transactionFileSource = (port: FileSystem.FileSystem, liveWorkspace?: object) =>
  Effect.map(CurrentObservationScope, (phase) =>
    phase?.isActive() && phase.fileSystem === port
      ? phase.physicalSource
      : liveWorkspace === undefined
        ? undefined
        : { workspace: liveWorkspace, fileSystem: port },
  );

/** One snapshot authority's named files, released when the enclosing transaction ends. */
export const makeTransactionFileTable = <Entry>() => {
  const locations = makeTransactionObservationTable(
    () => new WeakMap<object, WeakMap<object, Map<string, Entry>>>(),
  );
  return (workspace: object, authority: object) =>
    Effect.map(locations, (current) => {
      if (current === undefined) return undefined;
      let ports = current.get(workspace);
      if (ports === undefined) {
        ports = new WeakMap();
        current.set(workspace, ports);
      }
      let files = ports.get(authority);
      if (files === undefined) {
        files = new Map();
        ports.set(authority, files);
      }
      return files;
    });
};

interface PublishedPackageSelection {
  readonly add: (root: string) => void;
  readonly contains: (target: string, source: FileSystem.FileSystem) => boolean;
}
const PublishedPackage = Context.Reference<PublishedPackageSelection | undefined>(
  "@agentxm/workspace-kernel/workspace-state/PublishedPackage",
  { defaultValue: () => undefined },
);

/** Canonical acquisition supplies the actual root, after publication or integrity-checked reuse. */
export const selectPublishedPackage = (root: string) =>
  Effect.map(PublishedPackage, (selection) => selection?.add(root));

/** The publishing step selects the consumers of its confirmed canonical inputs.
 * Admission and independent validation remain outside those consumers. */
export const withPublishedPackageReads = <A, E, R>(
  root: string | undefined,
  use: (
    observe: <B, F, S>(body: Effect.Effect<B, F, S>) => Effect.Effect<B, F, S>,
  ) => Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const roots = new Set<string>();
    if (root !== undefined) roots.add(path.resolve(root));
    let open = true;
    const selection: PublishedPackageSelection = {
      add: (selected) => {
        if (open) roots.add(path.resolve(selected));
      },
      contains: (target, source) => {
        if (!open || source !== fs || path.resolve(target) !== target) return false;
        let directory = target;
        while (!roots.has(directory)) {
          const parent = path.dirname(directory);
          if (directory === parent) return false;
          directory = parent;
        }
        return true;
      },
    };
    return yield* use((body) => Effect.provideService(body, PublishedPackage, selection)).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          open = false;
          roots.clear();
        }),
      ),
    );
  });

export const isSelectedPublishedInput = (target: string, source: FileSystem.FileSystem) =>
  Effect.map(PublishedPackage, (selection) => selection?.contains(target, source) === true);

const packageFrames = makeTransactionFileTable<{ readonly key: string; readonly digest: string }>();

/** A strict-frame recipe may span physical queries only for a package selected by the
 * active publisher. Each file in the recipe must still confirm its native version. */
export const publishedFrameTable = (root: string, port: FileSystem.FileSystem) =>
  Effect.gen(function* () {
    const phase = yield* CurrentObservationScope;
    const source = phase?.physicalSource;
    if (!phase?.isActive() || phase.fileSystem !== port || !source) return undefined;
    if (!(yield* isSelectedPublishedInput(root, source.fileSystem))) return undefined;
    return yield* packageFrames(source.workspace, source.fileSystem);
  });

/** The ordinary phase cell owns these bytes even when the first consumer requests a digest. */
export const readRequestedTransactionFile = (
  file: string,
  source: FileSystem.FileSystem,
  confirmed: WeakMap<Uint8Array, object>,
) =>
  Effect.gen(function* () {
    const phase = yield* CurrentObservationScope;
    const physical = phase?.physicalSource;
    if (!phase?.isActive() || physical?.fileSystem !== source) return yield* source.readFile(file);
    if (physical.settingsPath !== file && physical.lockPath !== file) {
      if (!(yield* selectedFileTextMatches(phase.fileSystem, file))) {
        if (!(yield* isSelectedPublishedInput(file, source))) return yield* source.readFile(file);
      }
    }
    const captured = yield* admittedFileContent(source, file);
    if (Option.isNone(captured)) return yield* source.readFile(file);
    const bytes = captured.value.copyBytes();
    if (captured.value.current !== undefined) confirmed.set(bytes, captured.value);
    return bytes;
  });

/** A writer compares its exact current document independently of any read phase.
 * Without matching native-version authority, its filesystem supplies the bytes. */
export const readCurrentWorkspaceDocumentText = (port: FileSystem.FileSystem, file: string) =>
  Effect.gen(function* () {
    const captured = yield* admittedFileContent(port, file);
    return Option.isSome(captured)
      ? new TextDecoder().decode(captured.value.copyBytes())
      : yield* port.readFileString(file);
  });

/** Read text through the selected filesystem within a transaction, preserving platform errors. */
export const readTransactionFileText = (
  file: string,
  port: FileSystem.FileSystem,
  liveWorkspace?: object,
) =>
  Effect.gen(function* () {
    const phase = yield* CurrentObservationScope;
    if (phase?.isActive() && phase.fileSystem === port)
      return yield* readSelectedFileText(port, file);
    return yield* liveWorkspace === undefined
      ? port.readFileString(file)
      : readCurrentWorkspaceDocumentText(port, file);
  });
