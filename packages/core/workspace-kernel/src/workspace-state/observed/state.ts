import {
  makeTransactionFileTable,
  readTransactionFileText,
  transactionFileSource,
} from "../workspace/transaction-file-reads.js";
import type { SettingsSourceBytes } from "../desired/settings/read.js";
/** Cached scoped state-source loaders for `axm.json` and `axm.lock`. */

import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import type * as Path from "effect/Path";
import type {
  LockfileIoError,
  LockfileReadError,
  LockfileVersionUnsupported,
} from "../desired/lockfile/errors.js";
import { readLockfileBytes, type LockfileSourceBytes } from "../desired/lockfile/read.js";
import type { Lockfile } from "../desired/lockfile/schema.js";
import type { SettingsIoError, SettingsReadError } from "../desired/settings/errors.js";
import { decodeSettingsDocument, readSettingsBytes } from "../desired/settings/read.js";
import type { Settings } from "../desired/settings/schema.js";
import type { RawSourceBytes } from "../desired/source-bytes.js";
import type { Scope } from "./types.js";
import { freezeWorkspaceValue } from "../desired/freeze-value.js";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/** Decoded `axm.json` payload exposed by the settings cell. */
type DecodedSettings = Settings;

/** Decoded `axm.lock` payload exposed by the lockfile cell. */
type DecodedLockfile = Lockfile;

/** Cached decoded settings/lockfile cells plus their raw-bytes siblings. */
export interface ScopedStateLoaders {
  readonly settings: Effect.Effect<Option.Option<DecodedSettings>, SettingsReadError>;
  readonly lockfile: Effect.Effect<Option.Option<DecodedLockfile>, LockfileReadError>;
  readonly settingsRaw: Effect.Effect<Option.Option<SettingsSourceBytes>, SettingsIoError>;
  readonly lockfileRaw: Effect.Effect<
    Option.Option<RawSourceBytes>,
    LockfileIoError | LockfileVersionUnsupported
  >;
}

interface CapturedDocument<Raw, Decoded, E> {
  readonly raw: Option.Option<Raw>;
  readonly decoded: Effect.Effect<Option.Option<Decoded>, E>;
}

/** One current grammar per selected document. An independently acquired input
 * may reuse it only for matching path and exact bytes from the same port. */
interface DocumentGrammar<A> {
  current?: A;
}
export interface ScopedDocumentGrammar {
  readonly settings: DocumentGrammar<
    CapturedDocument<SettingsSourceBytes, Settings, SettingsReadError>
  >;
  readonly lockfile: DocumentGrammar<
    CapturedDocument<LockfileSourceBytes, Lockfile, LockfileReadError>
  >;
}

/** Construction inputs captured and threaded into every cached loader. */
export interface ScopedStateDeps {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly settingsPath: string;
  readonly lockfilePath: string | null;
  /** Filesystem adapter identity for a document read made directly under its write mutex. */
  readonly liveWorkspace?: object;
  readonly grammar?: ScopedDocumentGrammar;
}

// ---------------------------------------------------------------------------
// Lockfile loader (decode pipeline) — sources bytes from the cached raw cell
// ---------------------------------------------------------------------------

/** Decode lockfile from cached raw bytes. Source-independent (Decision 2). */
const loadLockfile = Effect.fn("workspace.read-model.state.lockfile")(function* (
  rawCell: Effect.Effect<Option.Option<LockfileSourceBytes>, LockfileIoError>,
): Effect.fn.Return<Option.Option<DecodedLockfile>, LockfileReadError> {
  const rawOpt = yield* rawCell;
  if (Option.isNone(rawOpt)) return Option.none<DecodedLockfile>();
  return Option.some(yield* rawOpt.value.accepted);
});

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** The grammar consumes the exact text observed by this operation. Matching admitted
 * text can share one lazy decode even when verifying it required a new physical read. */
const captureDocument = <Raw extends RawSourceBytes, Decoded, E>(
  decode: (raw: Effect.Effect<Option.Option<Raw>>) => Effect.Effect<Option.Option<Decoded>, E>,
) => {
  type Value = CapturedDocument<Raw, Decoded, E>;
  const table = makeTransactionFileTable<{ readonly text: string; readonly value: Value }>();
  const readSource = <ReadE>(
    deps: ScopedStateDeps,
    read: Effect.Effect<Option.Option<Raw>, ReadE>,
    grammar?: DocumentGrammar<Value>,
  ) =>
    Effect.cached(
      Effect.gen(function* () {
        const raw = yield* read.pipe(Effect.map(Option.map(freezeWorkspaceValue)));
        const source = yield* transactionFileSource(deps.fs, deps.liveWorkspace);
        const files =
          source === undefined || Option.isNone(raw)
            ? undefined
            : yield* table(source.workspace, source.fileSystem);
        if (files !== undefined && Option.isSome(raw)) {
          const previous = files.get(raw.value.path);
          if (previous?.text === raw.value.bytes) return previous.value;
        }
        const prior = grammar?.current;
        const same =
          prior !== undefined &&
          Option.isSome(prior.raw) &&
          Option.isSome(raw) &&
          prior.raw.value.path === raw.value.path &&
          prior.raw.value.bytes === raw.value.bytes;
        const value = same
          ? prior
          : { raw, decoded: yield* Effect.cached(decode(Effect.succeed(raw))) };
        if (grammar !== undefined) grammar.current = value;
        if (files !== undefined && Option.isSome(raw))
          files.set(raw.value.path, { text: raw.value.bytes, value });
        return value;
      }),
    );
  // A writer consults the same transaction/port table. It must confirm the
  // current text under its own lock before using this optional grammar.
  const selected = (workspace: object, port: FileSystem.FileSystem, path: string) =>
    Effect.map(table(workspace, port), (files) => {
      const value = files?.get(path);
      return value === undefined ? undefined : Option.getOrUndefined(value.value.raw);
    });
  return { readSource, selected };
};
const captureSettings = captureDocument<SettingsSourceBytes, Settings, SettingsReadError>(
  decodeSettingsDocument,
);
const captureLockfile = captureDocument<LockfileSourceBytes, Lockfile, LockfileReadError>(
  loadLockfile,
);
export const selectedSettingsSource = captureSettings.selected;
export const selectedLockfileSource = captureLockfile.selected;

/** Build the cached, requirement-free `ScopedStateLoaders` for one scope. */
export const makeScopedStateApi = Effect.fnUntraced(function* (
  _scope: Scope,
  deps: ScopedStateDeps,
): Effect.fn.Return<ScopedStateLoaders> {
  const { fs, settingsPath, lockfilePath } = deps;
  const readText = (file: string) => readTransactionFileText(file, fs, deps.liveWorkspace);
  const settingsDocument = yield* captureSettings.readSource(
    deps,
    readSettingsBytes({ fs, settingsPath, readText }),
    deps.grammar?.settings,
  );
  const settingsRaw = Effect.map(settingsDocument, (value) => value.raw);
  const settings = Effect.flatMap(settingsDocument, (value) => value.decoded);
  const lockDocument =
    lockfilePath === null
      ? Effect.succeed({ raw: Option.none<LockfileSourceBytes>(), decoded: Effect.succeedNone })
      : yield* captureLockfile.readSource(
          deps,
          readLockfileBytes(fs, lockfilePath, readText),
          deps.grammar?.lockfile,
        );
  const lockfileRaw = yield* Effect.cached(
    Effect.map(lockDocument, ({ raw }) =>
      Option.map(raw, ({ path, bytes }): RawSourceBytes => Object.freeze({ path, bytes })),
    ),
  );
  const lockfile = Effect.flatMap(lockDocument, (value) => value.decoded);
  return { settings, lockfile, settingsRaw, lockfileRaw } satisfies ScopedStateLoaders;
});
