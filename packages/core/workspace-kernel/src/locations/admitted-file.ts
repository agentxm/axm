/** A strong native file version identifies bytes for this admission. Derived digests are lazy. */
import { createHash } from "node:crypto";
import { withWork } from "@agentxm/host-primitives/work-observation";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as SynchronizedRef from "effect/SynchronizedRef";
import { ReadableFileVersions } from "./file-versions.js";
import { makeTransactionObservationTable } from "./transaction-observations.js";

const SelectedText = Context.Reference<
  { readonly file: string; readonly port: FileSystem.FileSystem } | undefined
>("@agentxm/workspace-kernel/locations/SelectedText", { defaultValue: () => undefined });

/** Select only this physical input for confirmation by the active observation port.
 * A live or substituted port continues to supply its own text. */
export const readSelectedFileText = (port: FileSystem.FileSystem, file: string) =>
  Effect.gen(function* () {
    // A readback on the raw host can confirm precisely the file whose prior
    // bytes were pinned under the native file lock. Substituted ports keep their
    // own text reader and an ordinary phase may select the same input itself.
    if (yield* wasReadUnderNativeWriteLock(port, file)) {
      const held = yield* admittedFileContent(port, file);
      if (Option.isSome(held) && held.value.current !== undefined)
        return new TextDecoder().decode(held.value.copyBytes());
    }
    return yield* port
      .readFileString(file)
      .pipe(Effect.provideService(SelectedText, { file, port }));
  });

/** Check whether the active text selection names this exact filesystem port and file. */
export const selectedFileTextMatches = (port: FileSystem.FileSystem, file: string) =>
  Effect.map(SelectedText, (selection) => selection?.port === port && selection.file === file);

/** Compute the SHA-256 hex digest of the original file bytes and account for the hashing work. */
export const preimageDigest = (bytes: Uint8Array) =>
  withWork(
    Effect.sync(() => createHash("sha256").update(bytes).digest("hex")),
    "axm.hash.preimage",
    {
      attributes: { "axm.work.count": 1, "axm.work.bytes": bytes.byteLength },
    },
  );

/** The last verified text publication for a physical file, retained until this transaction
 * ends. Reusing its SHA still requires independently observed, byte-equal material. */
interface PublishedTextDigest {
  readonly text: string;
  readonly digest: string;
}

const publications = makeTransactionObservationTable(
  () => new WeakMap<FileSystem.FileSystem, Map<string, PublishedTextDigest>>(),
);

/** Selected regular files from a newly installed directory can supply their exact UTF-8
 * digest to the projection. Publish only independently observed bytes and the SHA
 * computed by their physical readback. Binary material remains with its own caller. */
export const selectedPublicationDigests = (fs: FileSystem.FileSystem) =>
  Effect.map(publications, (ports) => {
    if (ports === undefined) return undefined;
    return (file: string, bytes: Uint8Array, digest: string) => {
      const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("utf8");
      if (Buffer.compare(bytes, Buffer.from(text, "utf8")) !== 0) return;
      const files = ports.get(fs) ?? new Map<string, PublishedTextDigest>();
      files.set(file, { text, digest });
      ports.set(fs, files);
    };
  });

/** Digest published UTF-8 text and retain its identity for the active transaction, if any. */
export const digestPublishedText = (fs: FileSystem.FileSystem, file: string, text: string) =>
  Effect.gen(function* () {
    const ports = yield* publications;
    if (ports === undefined) return yield* preimageDigest(Buffer.from(text, "utf8"));
    const files = ports.get(fs) ?? new Map<string, PublishedTextDigest>();
    const previous = files.get(file);
    if (previous?.text === text) return previous.digest;
    const digest = yield* preimageDigest(Buffer.from(text, "utf8"));
    files.set(file, { text, digest });
    ports.set(fs, files);
    return digest;
  });

/**
 * Reuse a verified publication digest for equal bytes on the same port and file, otherwise run
 * the supplied calculation.
 */
export const digestUsingPublication = (
  fs: FileSystem.FileSystem,
  file: string,
  material: string | Uint8Array,
  compute: Effect.Effect<string>,
) =>
  Effect.flatMap(publications, (ports) => {
    const published = ports?.get(fs)?.get(file);
    if (
      published !== undefined &&
      (typeof material === "string"
        ? material === published.text
        : Buffer.compare(material, Buffer.from(published.text, "utf8")) === 0)
    )
      return Effect.succeed(published.digest);
    return compute;
  });

export interface AdmittedFileContent {
  /** Consumers receive an independent copy. The digest always uses the retained original bytes. */
  readonly copyBytes: () => Uint8Array;
  readonly sha256: Effect.Effect<string>;
  /** Reconfirm the named physical entry after preserving the independent backup. */
  readonly current?: Effect.Effect<boolean>;
}
type Entry = {
  readonly stamp: string;
  readonly file: AdmittedFileContent;
  readonly matchesText: (text: string) => boolean;
};
type Slot = SynchronizedRef.SynchronizedRef<Entry | undefined>;
const makeFileCaptures = () => new WeakMap<object, Map<string, Slot>>();
const captures = makeTransactionObservationTable(makeFileCaptures);

interface TransitionDocumentPaths {
  readonly receipts: string;
  readonly aggregate?: { readonly settingsPath: string; readonly lockPath: string };
}

const HeldDocuments = Context.Reference<
  | {
      readonly fs: FileSystem.FileSystem;
      readonly paths: TransitionDocumentPaths;
      files: ReturnType<typeof makeFileCaptures> | undefined;
    }
  | undefined
>("@agentxm/workspace-kernel/locations/HeldDocuments", { defaultValue: () => undefined });

/** The transition acquires and consults its receipt store across units. An
 * aggregate apply also admits its selected settings and lock across unit journals.
 * A reusable file always requires a fresh physical version and the same port. */
export const withHeldWorkspaceDocuments = <A, E, R>(
  paths: TransitionDocumentPaths,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const owner: NonNullable<Context.Service.Shape<typeof HeldDocuments>> = {
      fs: yield* FileSystem.FileSystem,
      paths,
      files: makeFileCaptures(),
    };
    return yield* body.pipe(
      Effect.provideService(HeldDocuments, owner),
      Effect.ensuring(
        Effect.sync(() => {
          owner.files = undefined;
        }),
      ),
    );
  });

const fileCaptureTable = (fs: FileSystem.FileSystem, file: string) =>
  Effect.gen(function* () {
    const versions = yield* ReadableFileVersions;
    if (versions?.fileSystem !== fs) return undefined;
    const held = yield* HeldDocuments;
    const selected =
      held?.fs === fs &&
      (file === held.paths.receipts ||
        file === held.paths.aggregate?.settingsPath ||
        file === held.paths.aggregate?.lockPath);
    const authorities = (selected ? held.files : undefined) ?? (yield* captures);
    return authorities === undefined ? undefined : { authorities, versions };
  });

/** A receipt supplies its independently selected text. Reuse a prior SHA only
 * for its exact UTF-8 bytes on the same physical port and named file. */
export const digestAdmittedText = (
  fs: FileSystem.FileSystem,
  file: string,
  raw: string,
  compute: Effect.Effect<string>,
) =>
  digestUsingPublication(
    fs,
    file,
    raw,
    Effect.gen(function* () {
      const table = yield* fileCaptureTable(fs, file);
      const slot = table?.authorities.get(table.versions)?.get(file);
      const entry = slot === undefined ? undefined : yield* SynchronizedRef.get(slot);
      return yield* entry?.matchesText(raw) ? entry.file.sha256 : compute;
    }),
  );

/** A different native port, absent admission or unsupported file version uses the caller's own read. */
export const admittedFileContent = (
  fs: FileSystem.FileSystem,
  file: string,
  retain: "admission" | "once" = "admission",
) =>
  Effect.gen(function* () {
    const table = yield* fileCaptureTable(fs, file);
    if (table === undefined) return Option.none<AdmittedFileContent>();
    const { authorities, versions } = table;
    let files = authorities.get(versions);
    if (files === undefined) {
      files = new Map();
      authorities.set(versions, files);
    }
    let cell = retain === "admission" ? files.get(file) : undefined;
    if (cell === undefined) {
      cell = SynchronizedRef.makeUnsafe<Entry | undefined>(undefined);
      if (retain === "admission") files.set(file, cell);
    }
    return yield* SynchronizedRef.modifyEffect(cell, (prior) =>
      Effect.gen(function* () {
        const before = yield* (versions.versionOrMissing ?? versions.version)(file).pipe(
          Effect.withSpan("axm.content.version-before-read"),
        );
        if (before === undefined) return [Option.none<AdmittedFileContent>(), undefined] as const;
        if (before === prior?.stamp) return [Option.some(prior.file), prior] as const;
        const bytes = Uint8Array.from(yield* fs.readFile(file));
        const copyBytes = () => Uint8Array.from(bytes);
        const sha256 = yield* Effect.cached(
          digestUsingPublication(fs, file, bytes, preimageDigest(bytes)),
        );
        const current = versions.version(file).pipe(Effect.map((stamp) => stamp === before));
        if (!(yield* current.pipe(Effect.withSpan("axm.content.version-after-read"))))
          return [Option.some<AdmittedFileContent>({ copyBytes, sha256 }), undefined] as const;
        const captured: AdmittedFileContent = { copyBytes, sha256, current };
        const matchesText = (text: string) =>
          Buffer.compare(bytes, Buffer.from(text, "utf8")) === 0;
        return [Option.some(captured), { stamp: before, file: captured, matchesText }] as const;
      }),
    );
  });

const lockedReads = makeTransactionObservationTable(
  () => new WeakMap<FileSystem.FileSystem, Set<string>>(),
);

/** The protected reader nominates this physical file for a later, version-confirmed rollback claim. */
export const admittedFileUnderWriteLock = (fs: FileSystem.FileSystem, file: string) =>
  Effect.gen(function* () {
    const admitted = yield* admittedFileContent(fs, file);
    if (Option.isSome(admitted) && admitted.value.current !== undefined) {
      const ports = yield* lockedReads;
      if (ports !== undefined) {
        const names = ports.get(fs) ?? new Set<string>();
        names.add(file);
        ports.set(fs, names);
      }
    }
    return admitted;
  });

/** Substitute ports keep their own text reader. */
export const readNativeTextUnderWriteLock = (fs: FileSystem.FileSystem, file: string) =>
  Effect.gen(function* () {
    const admitted = yield* admittedFileUnderWriteLock(fs, file);
    if (Option.isNone(admitted) || admitted.value.current === undefined)
      return yield* fs.readFileString(file);
    return new TextDecoder().decode(admitted.value.copyBytes());
  });

/** Ordinary unrelated files continue using an independent binary rollback read. */
export const wasReadUnderNativeWriteLock = (fs: FileSystem.FileSystem, file: string) =>
  Effect.map(lockedReads, (ports) => ports?.get(fs)?.has(file) === true);
