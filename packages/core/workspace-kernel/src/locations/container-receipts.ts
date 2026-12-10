import { isLexicallyWithin } from "@agentxm/host-primitives";
import { observeNativeReferent, type NativeReferentObservation } from "./native-inode.js";
import {
  assertNativeMutationWithinRoots,
  matchesRootPort,
  type NativeAuthorityRootWitness,
  type NativeRootPortBinding,
} from "./native-authority-roots.js";
import { withWork } from "@agentxm/host-primitives/work-observation";
import { createHash } from "node:crypto";
import {
  admittedFileContent,
  admittedFileUnderWriteLock,
  digestAdmittedText,
  type AdmittedFileContent,
} from "./admitted-file.js";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  admitNativeMutationWithin,
  CanonicalNativePath,
  NativeResolutionRoot,
  assertResolvedNativeMutationWithin,
  resolveNativeEntryWithin,
  resolveObservedNativeEntryWithin,
  resolveObservedNativeEntry,
  NativeLocationError,
  readNativeEntryKind,
  resolveNativeReferent,
  type NativeEntryAddress,
} from "./native-address.js";

const EntryIdentity = Schema.Struct({
  device: Schema.String,
  inode: Schema.String,
  birthtime: Schema.Number,
  mode: Schema.Number,
});

const LocatedIdentity = Schema.Struct({ path: Schema.String, identity: EntryIdentity });
const AliasIdentity = Schema.Struct({
  path: Schema.String,
  entryPath: Schema.String,
  referentPath: Schema.String,
  linkTarget: Schema.optionalKey(Schema.String),
});

const ContainerIdentitySchema = Schema.Struct({
  nativeRoot: Schema.String,
  ownerRoot: Schema.String,
  identityOwnerRoot: Schema.String,
  target: Schema.String,
  physicalPath: Schema.String,
  owner: LocatedIdentity,
  root: LocatedIdentity,
  parents: Schema.Array(LocatedIdentity),
  entry: EntryIdentity,
  aliases: Schema.Array(AliasIdentity),
});
export type ContainerIdentity = typeof ContainerIdentitySchema.Type;

/** Compare the complete persisted route, alias set, parent chain and physical entry. */
export const sameContainerIdentity = (
  current: ContainerIdentity,
  stored: ContainerIdentity,
): boolean => JSON.stringify(current) === JSON.stringify(stored);

const NonNegativeInteger = Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0));
const Sha256 = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u));
const Syntax = Schema.String.check(Schema.isPattern(/^[\s{}[\],:]*$/u));

/** Offsets and lengths address the post-insertion text; no config values are stored. */
const StructuralInverseSchema = Schema.Struct({
  beforeSha256: Sha256,
  afterSha256: Sha256,
  edits: Schema.Array(
    Schema.Struct({ offset: NonNegativeInteger, length: NonNegativeInteger, syntax: Syntax }),
  ),
});
export type StructuralInverse = typeof StructuralInverseSchema.Type;

const ContainerReceiptSchema = Schema.Struct({
  unit: Schema.NonEmptyString,
  kind: Schema.Literals([
    "created-file",
    "created-directory",
    "inserted-container",
    "inserted-key",
  ]),
  identity: ContainerIdentitySchema,
  contentSha256: Schema.optionalKey(Sha256),
  absentBefore: Schema.optionalKey(Schema.Boolean),
  inverse: Schema.optionalKey(StructuralInverseSchema),
});
export type ContainerReceipt = typeof ContainerReceiptSchema.Type;

const ContainerReceiptsSchema = Schema.Struct({
  version: Schema.Literal(1),
  entries: Schema.Array(ContainerReceiptSchema),
  createdDirectories: Schema.Array(ContainerIdentitySchema),
});
export type ContainerReceipts = typeof ContainerReceiptsSchema.Type;

export interface ContainerIdentityContext {
  readonly nativeRoot: string;
  readonly ownerRoot?: string;
  /** Runtime lifetime proof can use an existing ancestor before its workspace owner exists. */
  readonly identityOwnerRoot?: string;
  readonly target: string;
  readonly aliases?: ReadonlyArray<string>;
}

const identityOfObserved = (target: string, observed: NativeReferentObservation) =>
  Effect.gen(function* () {
    const { inode, birthtime } = observed;
    if (inode === undefined || birthtime === undefined || birthtime <= 0) {
      return yield* Effect.fail(
        new NativeLocationError({
          target,
          reason: "unreadable",
          cause: "entry-identity-unavailable",
        }),
      );
    }
    return { device: observed.device, inode, birthtime, mode: observed.mode };
  });

/** Observe a directory's continuous identity, consuming a same-capture physical stat when available. */
const directoryIdentityAt = (
  target: string,
  physical: string,
  failure: string,
  observed?: NativeReferentObservation,
) =>
  Effect.gen(function* () {
    const info =
      observed ?? observeNativeReferent(yield* (yield* FileSystem.FileSystem).stat(physical));
    if (info.type !== "Directory")
      return yield* new NativeLocationError({ target, reason: "unreadable", cause: failure });
    return { path: physical, identity: yield* identityOfObserved(physical, info) };
  });

/** One capture's resolved routes and owner observation, before the container is observed. */
interface AdmittedContainer {
  readonly directories: ReadonlyMap<string, NativeReferentObservation>;
  readonly nativeRoot: string;
  readonly ownerRoot: string;
  readonly identityOwnerRoot: string;
  readonly target: string;
  readonly aliases: ReadonlyArray<string>;
  readonly owner: typeof LocatedIdentity.Type;
  readonly rootPath: string;
  readonly address: NativeEntryAddress;
  readonly referent: Option.Option<NativeReferentObservation>;
}

/** Observe the admitted container, its root, parents and aliases into its identity. */
const completeContainerIdentity = (admitted: AdmittedContainer) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { nativeRoot, ownerRoot, identityOwnerRoot, target, owner, rootPath } = admitted;
    const { address, referent } = admitted;
    const physicalPath = address.referentPath;
    if (physicalPath === undefined || address.kind === "absent")
      return yield* new NativeLocationError({
        target,
        reason: "unreadable",
        cause: "container-absent",
      });
    const entryInfo = Option.isSome(referent)
      ? referent.value
      : observeNativeReferent(yield* fs.stat(physicalPath));
    const root =
      rootPath === owner.path
        ? owner
        : yield* directoryIdentityAt(
            nativeRoot,
            rootPath,
            "native-root-not-directory",
            physicalPath === rootPath ? entryInfo : undefined,
          );
    if (entryInfo.type !== "File" && entryInfo.type !== "Directory")
      return yield* new NativeLocationError({
        target,
        reason: "unreadable",
        cause: "container-shape-unsupported",
      });
    const entry = yield* identityOfObserved(physicalPath, entryInfo);
    const parents: Array<typeof LocatedIdentity.Type> = [];
    let parent = path.dirname(physicalPath);
    while (parent !== rootPath && physicalPath !== rootPath) {
      parents.push(
        parent === owner.path
          ? owner
          : yield* directoryIdentityAt(
              parent,
              parent,
              "parent-not-directory",
              admitted.directories.get(parent),
            ),
      );
      const next = path.dirname(parent);
      if (next === parent) return yield* new NativeLocationError({ target, reason: "escape" });
      parent = next;
    }
    const aliases: Array<typeof AliasIdentity.Type> = [];
    for (const alias of [
      ...new Set([target, ...admitted.aliases.map((value) => path.resolve(value))]),
    ].sort()) {
      const resolved =
        alias === target ? address : yield* resolveNativeEntryWithin(alias, rootPath);
      if (resolved.referentPath !== physicalPath)
        return yield* new NativeLocationError({
          target: alias,
          reason: "unreadable",
          cause: "alias-does-not-address-container",
        });
      aliases.push({
        path: alias,
        entryPath: resolved.entryPath,
        referentPath: physicalPath,
        ...(resolved.linkTarget === undefined ? {} : { linkTarget: resolved.linkTarget }),
      });
    }
    return {
      nativeRoot,
      ownerRoot,
      identityOwnerRoot,
      target,
      physicalPath,
      owner,
      root,
      parents,
      entry,
      aliases,
    };
  });

const asCaptureFailure =
  (target: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.mapError((cause) =>
        cause instanceof NativeLocationError
          ? cause
          : new NativeLocationError({ target, reason: "unreadable", cause }),
      ),
    );

const resolveContainerRoute = (args: ContainerIdentityContext, admittedOrdinaryRoot?: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const nativeRoot = path.resolve(args.nativeRoot);
    const ownerRoot = path.resolve(args.ownerRoot ?? nativeRoot);
    const identityOwnerRoot = path.resolve(args.identityOwnerRoot ?? ownerRoot);
    const target = path.resolve(args.target);
    // A self-rooted anchor needs its exact leaf (including a link), referent and
    // directory identity. The entry resolution supplies all three in this capture.
    const selected =
      target === identityOwnerRoot || target === nativeRoot
        ? yield* resolveObservedNativeEntry(target)
        : undefined;
    const physical = (root: string) =>
      root === target && selected?.address.referentPath !== undefined
        ? Effect.succeed(selected.address.referentPath)
        : root === admittedOrdinaryRoot
          ? Effect.succeed(root)
          : resolveNativeReferent(root);
    const ownerPath = yield* physical(identityOwnerRoot);
    const targetInfo =
      selected === undefined ? undefined : Option.getOrUndefined(selected.referent);
    const owner = yield* directoryIdentityAt(
      ownerRoot,
      ownerPath,
      "workspace-owner-not-directory",
      selected?.address.referentPath === ownerPath ? targetInfo : undefined,
    );
    const rootPath = nativeRoot === identityOwnerRoot ? ownerPath : yield* physical(nativeRoot);
    const physicalOwnerRoot =
      ownerRoot === identityOwnerRoot
        ? ownerPath
        : ownerRoot === nativeRoot
          ? rootPath
          : yield* physical(ownerRoot);
    const { address, referent } =
      selected ?? (yield* resolveObservedNativeEntryWithin(target, rootPath));
    return {
      nativeRoot,
      ownerRoot,
      identityOwnerRoot,
      target,
      aliases: args.aliases ?? [],
      owner,
      rootPath,
      physicalOwnerRoot,
      address,
      referent,
    };
  });

const captureIdentity = (args: ContainerIdentityContext, admittedOrdinaryRoot?: string) =>
  Effect.gen(function* () {
    const route = yield* resolveContainerRoute(args, admittedOrdinaryRoot);
    const directories = new Map<string, NativeReferentObservation>();
    yield* assertResolvedNativeMutationWithin({
      observeDirectory: (directory, referent) => directories.set(directory, referent),
      physicalRoot: route.rootPath,
      physicalOwnerRoot: route.physicalOwnerRoot,
      target: route.target,
      mutation: "content",
      address: route.address,
    });
    return yield* completeContainerIdentity({ ...route, directories });
  }).pipe(asCaptureFailure(args.target));

/** Authorize the child entry at the write boundary. The same live route supplies
 * the ancestor observations needed to confirm its previously accepted parent. */
export const admitDirectoryCreation = (
  target: string,
  nativeRoot: string,
  ownerRoot: string,
  parent: ContainerIdentity,
) =>
  Effect.gen(function* () {
    const directories = new Map<string, NativeReferentObservation>();
    const admitted = yield* admitNativeMutationWithin(
      nativeRoot,
      target,
      "entry",
      ownerRoot,
      (directory, referent) => directories.set(directory, referent),
    );
    const route = yield* resolveContainerRoute(
      {
        target: parent.target,
        nativeRoot: parent.nativeRoot,
        ownerRoot: parent.ownerRoot,
        identityOwnerRoot: parent.identityOwnerRoot,
      },
      parent.nativeRoot === admitted.physicalRoot && nativeRoot === parent.nativeRoot
        ? admitted.physicalRoot
        : undefined,
    );
    const actual = yield* completeContainerIdentity({ ...route, directories });
    return sameContainerIdentity(actual, parent);
  }).pipe(asCaptureFailure(target));

/** The ordinary spelling established in one immediately preceding admission. */
export interface NativeContainerAdmission extends NativeRootPortBinding {
  readonly nativeRoot: string;
  readonly address: NativeEntryAddress;
  readonly root: { readonly ordinary: boolean; readonly physicalRoot: string };
}

/** Capture proof after admission. The entry, its aliases, parent identities and
 * containment remain fresh even when this assertion already resolved the root. */
export const captureContainerIdentity = (
  current: ContainerIdentityContext,
  admission?: NativeContainerAdmission,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const subject = admission?.address;
    const covers =
      subject &&
      (current.target === subject.lexicalPath ||
        (subject.lexicalPath === subject.entryPath &&
          path.dirname(subject.entryPath) === current.target));
    const ordinary =
      covers &&
      admission?.root.ordinary &&
      (yield* matchesRootPort(admission)) &&
      admission.nativeRoot === current.nativeRoot &&
      admission.nativeRoot === admission.root.physicalRoot &&
      admission.nativeRoot === current.ownerRoot &&
      (current.identityOwnerRoot ?? current.ownerRoot) === current.ownerRoot
        ? admission.nativeRoot
        : undefined;
    // One live content admission already returns the ordinary leaf, the exact
    // physical owner/root spelling and the marker checks needed by a receipt.
    const ownerRoot = current.ownerRoot ?? current.nativeRoot;
    if (
      ordinary === undefined &&
      current.nativeRoot === ownerRoot &&
      (current.identityOwnerRoot ?? ownerRoot) === ownerRoot &&
      !current.aliases?.length &&
      path.resolve(current.target) !== path.resolve(ownerRoot) &&
      isLexicallyWithin(path, ownerRoot, current.target, { windowsPrefix: true })
    ) {
      const host = yield* CanonicalNativePath;
      if (
        host?.spellsAncestors &&
        host.fileSystem === (yield* FileSystem.FileSystem) &&
        (yield* NativeResolutionRoot) === undefined
      ) {
        return (yield* admitAndCaptureContainerIdentity({
          nativeRoot: current.nativeRoot,
          ownerRoot,
          target: current.target,
        })).identity;
      }
    }
    return yield* captureIdentity(current, ordinary);
  });

/** Select the live content route and complete its identity in the same observation.
 * A bounded root selection also enforces the supplied witnesses before choosing its root. */
export const admitAndCaptureContainerIdentity = (
  args: {
    readonly ownerRoot: string;
    readonly target: string;
    readonly aliases?: readonly string[];
  } & (
    | { readonly nativeRoot: string }
    | {
        readonly nativeRoots: readonly string[];
        readonly witnesses: readonly NativeAuthorityRootWitness[];
      }
  ),
): Effect.Effect<
  { readonly address: NativeEntryAddress; readonly identity: ContainerIdentity },
  NativeLocationError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const directories = new Map<string, NativeReferentObservation>();
    const observe = (directory: string, referent: NativeReferentObservation) => {
      directories.set(directory, referent);
    };
    const admitted =
      "nativeRoots" in args
        ? yield* assertNativeMutationWithinRoots(
            args.nativeRoots,
            args.target,
            "content",
            args.ownerRoot,
            args.witnesses,
            undefined,
            observe,
          ).pipe(
            Effect.map((selection) => ({
              ...selection,
              physicalRoot: selection.root.physicalRoot,
              binding: selection,
            })),
          )
        : {
            ...(yield* admitNativeMutationWithin(
              args.nativeRoot,
              args.target,
              "content",
              args.ownerRoot,
              observe,
            )),
            nativeRoot: args.nativeRoot,
            binding: undefined,
            ownerReferent: undefined,
          };
    const nativeRoot = path.resolve(admitted.nativeRoot);
    const ownerRoot = path.resolve(args.ownerRoot);
    const target = path.resolve(args.target);
    if (admitted.binding && !(yield* matchesRootPort(admitted.binding))) {
      const identity = yield* captureIdentity({
        nativeRoot,
        ownerRoot,
        target,
        ...(args.aliases ? { aliases: args.aliases } : {}),
      });
      return { address: admitted.address, identity };
    }
    const sameOwner =
      admitted.address.referentPath === admitted.physicalOwnerRoot
        ? Option.getOrUndefined(admitted.referent)
        : admitted.ownerReferent;
    const identity = yield* Effect.gen(function* () {
      const owner = yield* directoryIdentityAt(
        ownerRoot,
        admitted.physicalOwnerRoot,
        "workspace-owner-not-directory",
        sameOwner,
      );
      return yield* completeContainerIdentity({
        directories,
        nativeRoot,
        ownerRoot,
        identityOwnerRoot: ownerRoot,
        target,
        aliases: args.aliases ?? [],
        owner,
        rootPath: admitted.physicalRoot,
        address: admitted.address,
        referent: admitted.referent,
      });
    }).pipe(asCaptureFailure(args.target));
    return { address: admitted.address, identity };
  });

const sameNativeEntry = (
  expected: ContainerIdentity["entry"],
  observed: NativeReferentObservation,
) =>
  observed.inode === expected.inode &&
  observed.device === expected.device &&
  observed.birthtime === expected.birthtime &&
  observed.mode === expected.mode;

/** Bind the document receipt to the file staged by the writer. */
export const matchesPublishedFile = (receipt: ContainerIdentity, staged: FileSystem.File.Info) =>
  staged.type === "File" && sameNativeEntry(receipt.entry, observeNativeReferent(staged));

/** Match the ordinary directory a creation receipt names to this admission's live entry. */
export const matchesRecordedDirectory = (
  identity: ContainerIdentity,
  address: NativeEntryAddress,
  referent: Option.Option<NativeReferentObservation>,
): boolean =>
  address.kind === "directory" &&
  address.entryPath === identity.target &&
  address.referentPath === identity.physicalPath &&
  Option.isSome(referent) &&
  sameNativeEntry(identity.entry, referent.value);

/** A final descendant receipt also verifies each ordinary ancestor in its recorded path.
 * The ancestor contributes its current ordinary spelling and native identity to that shared route. */
const matchesRecordedParent = (
  identity: ContainerIdentity,
  descendant: ContainerIdentity,
  address: NativeEntryAddress,
  referent: Option.Option<NativeReferentObservation>,
): boolean => {
  const target = identity.target;
  if (
    !matchesRecordedDirectory(identity, address, referent) ||
    descendant.target !== descendant.physicalPath
  )
    return false;
  const at = descendant.parents.findIndex((parent) => parent.path === target);
  const parent = descendant.parents[at];
  if (parent === undefined) return false;
  const expected: ContainerIdentity = {
    ...descendant,
    target,
    physicalPath: target,
    entry: parent.identity,
    parents: descendant.parents.slice(at + 1),
    aliases: [{ path: target, entryPath: target, referentPath: target }],
  };
  return sameContainerIdentity(identity, expected);
};

/** A copied workspace, recreated entry, replaced parent, or retargeted alias expires proof. */
export const verifyContainerIdentity = (
  identity: ContainerIdentity,
  current: ContainerIdentityContext,
  admission?: NativeContainerAdmission,
): Effect.Effect<boolean, never, FileSystem.FileSystem | Path.Path> => {
  return captureContainerIdentity(current, admission).pipe(
    Effect.map((observed) => sameContainerIdentity(observed, identity)),
    Effect.catch(() => Effect.succeed(false)),
  );
};

/** Directories created together form an ancestor chain. Observe each ordinary spelling
 * before confirming the deepest receipt, whose full owner and parent chain completes
 * compatible ancestor proofs. Unrelated or stale receipts are verified separately. */
export const verifiedCreatedDirectories = (
  directories: ReadonlyArray<ContainerIdentity>,
  verify: (
    identity: ContainerIdentity,
  ) => Effect.Effect<boolean, never, FileSystem.FileSystem | Path.Path> = (identity) =>
    verifyContainerIdentity(identity, {
      target: identity.target,
      nativeRoot: identity.nativeRoot,
      ownerRoot: identity.ownerRoot,
      identityOwnerRoot: identity.identityOwnerRoot,
    }),
): Effect.Effect<ReadonlyArray<ContainerIdentity>, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const deepest = directories.reduce<ContainerIdentity | undefined>(
      (selected, item) =>
        !selected || item.target.length > selected.target.length ? item : selected,
      undefined,
    );
    if (!deepest) return [];
    const proposed = new Set<ContainerIdentity>();
    for (const directory of directories) {
      if (
        directory === deepest ||
        !deepest.parents.some((parent) => parent.path === directory.target)
      )
        continue;
      const observed = yield* resolveObservedNativeEntryWithin(
        directory.target,
        directory.root.path,
      ).pipe(Effect.option);
      if (
        Option.isSome(observed) &&
        matchesRecordedParent(directory, deepest, observed.value.address, observed.value.referent)
      )
        proposed.add(directory);
    }
    const verified = yield* verify(deepest);
    const accepted: ContainerIdentity[] = [];
    for (const directory of directories) {
      if (directory === deepest || (verified && proposed.has(directory))) {
        if (verified) accepted.push(directory);
      } else if (yield* verify(directory)) accepted.push(directory);
    }
    return accepted;
  });

const sha256 = (text: string) =>
  Effect.sync(() => createHash("sha256").update(text).digest("hex")).pipe((effect) =>
    withWork("axm.hash.receipt", effect, {
      attributes: { "axm.work.count": 1, "axm.work.bytes": Buffer.byteLength(text) },
    }),
  );

/** Text bound to the receipt digest that hashed it; only this module creates one. */
class DigestedText {
  readonly #raw: string;
  readonly #sha256: string;
  constructor(raw: string, sha256: string) {
    this.#raw = raw;
    this.#sha256 = sha256;
  }
  get raw(): string {
    return this.#raw;
  }
  get sha256(): string {
    return this.#sha256;
  }
}

/** One receipt digest of `raw`, kept with the exact text it hashed. */
interface ReceiptSource {
  readonly fs: FileSystem.FileSystem;
  readonly file: string;
}
const receiptDigest = (text: string, source?: ReceiptSource) =>
  source === undefined
    ? sha256(text)
    : digestAdmittedText(source.fs, source.file, text, sha256(text));

export const digestText = (raw: string, source?: ReceiptSource): Effect.Effect<DigestedText> =>
  Effect.map(receiptDigest(raw, source), (hash) => new DigestedText(raw, hash));

/** The inverse application of an already digested text; hashes only the restored result. */
export const applyDigestedStructuralInverse = (
  text: DigestedText,
  inverse: StructuralInverse,
): Effect.Effect<Option.Option<DigestedText>> =>
  Effect.gen(function* () {
    if (text.sha256 !== inverse.afterSha256) return Option.none();
    const edits = [...inverse.edits].sort((left, right) => right.offset - left.offset);
    let result = text.raw;
    let precedingStart = text.raw.length;
    for (const edit of edits) {
      if (
        !Number.isSafeInteger(edit.offset) ||
        !Number.isSafeInteger(edit.length) ||
        edit.offset < 0 ||
        edit.length < 0 ||
        edit.offset + edit.length > precedingStart ||
        !/^[\s{}[\],:]*$/.test(edit.syntax)
      )
        return Option.none();
      result = result.slice(0, edit.offset) + edit.syntax + result.slice(edit.offset + edit.length);
      precedingStart = edit.offset;
    }
    const restored = yield* digestText(result);
    return restored.sha256 === inverse.beforeSha256 ? Option.some(restored) : Option.none();
  });

/** The complete digest guard deliberately expires when unrelated intent changes the file. */
export const applyStructuralInverse = (
  raw: string,
  inverse: StructuralInverse,
  source?: ReceiptSource,
): Effect.Effect<Option.Option<string>> =>
  Effect.gen(function* () {
    const restored = yield* applyDigestedStructuralInverse(yield* digestText(raw, source), inverse);
    return Option.map(restored, (value) => value.raw);
  });

type StructuralEdit = StructuralInverse["edits"][number];

/** The syntax-only edits that restore `before` from `after`, or none when content changed. */
const structuralEdits = (before: string, after: string): Option.Option<Array<StructuralEdit>> => {
  if (before === after) return Option.none();
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix])
    prefix++;
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    before[before.length - suffix - 1] === after[after.length - suffix - 1]
  )
    suffix++;
  const syntax = before.slice(prefix, before.length - suffix);
  if (/^[\s{}[\],:]*$/.test(syntax))
    return Option.some([{ offset: prefix, length: after.length - prefix - suffix, syntax }]);
  // A formatter may change several whitespace spans around an insertion.
  // Every significant original character must still occur in order in the
  // exact postimage; missing content cannot be reconstructed by this receipt.
  const edits: Array<StructuralEdit> = [];
  let beforeCursor = 0;
  let afterCursor = 0;
  for (const match of before.matchAll(/[^\s{}[\],:]/gu)) {
    const found = after.indexOf(match[0], afterCursor);
    if (found < 0) return Option.none();
    const syntax = before.slice(beforeCursor, match.index);
    if (after.slice(afterCursor, found) !== syntax)
      edits.push({ offset: afterCursor, length: found - afterCursor, syntax });
    beforeCursor = match.index + match[0].length;
    afterCursor = found + match[0].length;
  }
  const remainingSyntax = before.slice(beforeCursor);
  if (after.slice(afterCursor) !== remainingSyntax)
    edits.push({
      offset: afterCursor,
      length: after.length - afterCursor,
      syntax: remainingSyntax,
    });
  return Option.some(edits);
};

/** True exactly when `deriveStructuralInverse` would yield a receipt; computes no digest. */
export const isStructuralInsertion = (before: string, after: string): boolean =>
  Option.isSome(structuralEdits(before, after));

/** Retain significant preimage characters in place; persist only syntax and edit positions. */
export const deriveStructuralInverse = (
  before: string,
  after: string,
  source?: ReceiptSource,
): Effect.Effect<Option.Option<StructuralInverse>> =>
  Effect.gen(function* () {
    const edits = structuralEdits(before, after);
    if (Option.isNone(edits)) return Option.none();
    return Option.some({
      beforeSha256: yield* receiptDigest(before, source),
      afterSha256: yield* receiptDigest(after, source),
      edits: edits.value,
    });
  });

/** These callbacks supply the existing transaction and serialization boundaries. */
export interface ContainerReceiptMutation<E, R> {
  readonly withLock: <A, E2, R2>(
    target: string,
    effect: Effect.Effect<A, E2, R2>,
  ) => Effect.Effect<A, E | E2, R | R2>;
  /** Current admission's exclusive creation proof, persisted in this same store. */
  readonly inheritedDirectories?: Effect.Effect<ReadonlyArray<ContainerIdentity>, E, R>;
  readonly createDirectory: (target: string) => Effect.Effect<boolean, E, R>;
  readonly recordCreatedDirectory?: (identity: ContainerIdentity) => Effect.Effect<void, E, R>;
  /**
   * `prior` is the store text this update read under `withLock`, or none when
   * the store was absent. The writer still owns authorization, protection,
   * and the decision to skip identical bytes.
   */
  readonly write: (
    target: string,
    contents: string,
    prior: { readonly text: Option.Option<string> },
  ) => Effect.Effect<void, E, R>;
  readonly retire: (
    target: string,
    expected: "file" | ContainerIdentity,
  ) => Effect.Effect<void, E, R>;
}

export const containerReceiptPath = (path: Path.Path, workspaceDir: string): string =>
  path.join(workspaceDir, "projection-containers.json");

const decodeReceipts = Schema.decodeUnknownEffect(Schema.fromJsonString(ContainerReceiptsSchema), {
  onExcessProperty: "error",
});
// The capture owns its one decoding. Once its admitted version expires, no
// file or transaction lookup can recover this result under the next identity.
const receiptDecoders = new WeakMap<
  AdmittedFileContent,
  Effect.Effect<ContainerReceipts, Schema.SchemaError>
>();
/** The decoded store and the exact text it was decoded from, or none when absent. */
const readContainerReceiptsText = (
  workspaceDir: string,
  captureFile = admittedFileContent,
): Effect.Effect<
  { readonly receipts: ContainerReceipts; readonly text: Option.Option<string> },
  NativeLocationError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const target = containerReceiptPath(path, workspaceDir);
    const kind = yield* readNativeEntryKind(target);
    if (kind === "absent")
      return {
        receipts: { version: 1, entries: [], createdDirectories: [] } satisfies ContainerReceipts,
        text: Option.none(),
      };
    if (kind !== "file")
      return yield* new NativeLocationError({
        target,
        reason: "unreadable",
        cause: "receipt-file-not-ordinary",
      });
    const captured = yield* captureFile(fs, target).pipe(
      Effect.mapError(
        () =>
          new NativeLocationError({ target, reason: "unreadable", cause: "receipt-read-failed" }),
      ),
    );
    const text = Option.isSome(captured)
      ? new TextDecoder().decode(captured.value.copyBytes())
      : yield* fs.readFileString(target).pipe(
          Effect.mapError(
            () =>
              new NativeLocationError({
                target,
                reason: "unreadable",
                cause: "receipt-read-failed",
              }),
          ),
        );
    const decode = withWork("axm.parse.receipts", decodeReceipts(text), {
      attributes: { "axm.work.count": 1 },
    });
    let read = decode;
    if (Option.isSome(captured)) {
      const existing = receiptDecoders.get(captured.value);
      if (existing) read = existing;
      else {
        const fresh = yield* Effect.cached(decode);
        read = receiptDecoders.get(captured.value) ?? fresh;
        receiptDecoders.set(captured.value, read);
      }
    }
    const receipts = yield* read.pipe(
      Effect.mapError(
        () =>
          new NativeLocationError({
            target,
            reason: "unreadable",
            cause: "invalid-container-receipts",
          }),
      ),
    );
    return {
      receipts: Option.isSome(captured) ? structuredClone(receipts) : receipts,
      text: Option.some(text),
    };
  });

export const readContainerReceipts = (
  workspaceDir: string,
): Effect.Effect<ContainerReceipts, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
  Effect.map(readContainerReceiptsText(workspaceDir), ({ receipts }) => receipts);

type ReceiptChange = (entries: ReadonlyArray<ContainerReceipt>) => ReadonlyArray<ContainerReceipt>;

/** Store text read under the lock, with the decoded receipts it holds. */
type LockedStore = Effect.Success<ReturnType<typeof readContainerReceiptsText>>;

/** Empty `entries` retire the store and its proven empty created directories. */
const retireStore = <E, R>(
  target: string,
  current: ContainerReceipts,
  mutation: ContainerReceiptMutation<E, R>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    yield* mutation.retire(target, "file");
    for (const identity of [...current.createdDirectories].sort(
      (left, right) => right.physicalPath.length - left.physicalPath.length,
    )) {
      if (
        !(yield* verifyContainerIdentity(identity, {
          nativeRoot: identity.nativeRoot,
          ownerRoot: identity.ownerRoot,
          identityOwnerRoot: identity.identityOwnerRoot,
          target: identity.target,
        })) ||
        (yield* fs.readDirectory(identity.physicalPath).pipe(
          Effect.mapError(
            (cause) =>
              new NativeLocationError({
                target: identity.target,
                reason: "unreadable",
                cause,
              }),
          ),
        )).length !== 0
      )
        continue;
      yield* mutation.retire(identity.physicalPath, identity);
    }
  });

/** Publish non-empty `entries` over the locked read, merging this admission's created directories. */
const publishStore = <E, R>(
  workspaceDir: string,
  target: string,
  locked: LockedStore,
  entries: ReadonlyArray<ContainerReceipt>,
  mutation: ContainerReceiptMutation<E, R>,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const createdDirectories = [...locked.receipts.createdDirectories];
    const inherited = yield* mutation.inheritedDirectories ?? Effect.succeed([]);
    const remaining = inherited.filter(
      (identity) =>
        !createdDirectories.some((entry) => entry.physicalPath === identity.physicalPath),
    );
    const verified = yield* verifiedCreatedDirectories(remaining);
    for (const identity of verified) {
      if (!createdDirectories.some((entry) => entry.physicalPath === identity.physicalPath))
        createdDirectories.push(identity);
    }
    // A present store or a freshly verified parent already established this directory.
    // If it disappears before publication, the writer must fail instead of recreating it.
    const parent = path.dirname(target);
    const parentVerified = verified.some(
      (identity) => identity.target === parent && identity.physicalPath === parent,
    );
    if (Option.isNone(locked.text) && !parentVerified) {
      const missing: string[] = [];
      let ancestor = parent;
      while (
        !(yield* fs
          .exists(ancestor)
          .pipe(
            Effect.mapError(
              (cause) => new NativeLocationError({ target: ancestor, reason: "unreadable", cause }),
            ),
          ))
      ) {
        missing.push(ancestor);
        const parent = path.dirname(ancestor);
        if (parent === ancestor)
          return yield* new NativeLocationError({ target, reason: "unreadable" });
        ancestor = parent;
      }
      if (missing.length > 0) {
        // The store belongs to this workspace, independently of the native
        // root addressed by its first receipt. Writes remain callback-authorized.
        const proof = {
          nativeRoot: ancestor,
          ownerRoot: path.dirname(workspaceDir),
          target: ancestor,
        };
        const anchor = yield* captureContainerIdentity(proof);
        for (const directory of missing.reverse()) {
          if (!(yield* verifyContainerIdentity(anchor, proof)))
            return yield* new NativeLocationError({
              target,
              reason: "unreadable",
              cause: "receipt-store-parent-changed",
            });
          // Once mkdir succeeds, interruption must wait until its identity has entered the journal.
          yield* Effect.uninterruptible(
            Effect.gen(function* () {
              const created = yield* mutation.createDirectory(directory);
              const identity = yield* captureContainerIdentity({ ...proof, target: directory });
              if (created) {
                if (mutation.recordCreatedDirectory)
                  yield* mutation.recordCreatedDirectory(identity);
                createdDirectories.push(identity);
              }
            }),
          );
        }
        if (!(yield* verifyContainerIdentity(anchor, proof)))
          return yield* new NativeLocationError({
            target,
            reason: "unreadable",
            cause: "receipt-store-parent-changed",
          });
      }
    }
    // Decode before persisting even when a caller supplies typed values.
    const next = yield* Schema.decodeUnknownEffect(ContainerReceiptsSchema, {
      onExcessProperty: "error",
    })({ version: 1, entries, createdDirectories }).pipe(
      (effect) => withWork("axm.parse.receipts", effect, { attributes: { "axm.work.count": 1 } }),
      Effect.mapError(
        () =>
          new NativeLocationError({
            target,
            reason: "unreadable",
            cause: "invalid-container-receipts",
          }),
      ),
    );
    yield* mutation.write(target, `${JSON.stringify(next, null, 2)}\n`, { text: locked.text });
  });

/** True when `entries` would leave the locked store as it is. */
const unchanged = (
  entries: ReadonlyArray<ContainerReceipt>,
  current: ReadonlyArray<ContainerReceipt>,
): boolean => JSON.stringify(entries) === JSON.stringify(current);

/**
 * The states, by index, that one physical step each publishes (or retires when
 * empty) so the store ends as one update per change would leave it, with
 * the same final state, the same footprint labels (`created` for a write to an
 * absent store, `modified` for a write over one, `removed` for a retirement),
 * and the same created directories retired. Consecutive writes collapse into
 * the last one, except the first write to an absent store, and a last write
 * that would equal the state before it, which keep a write of their own.
 */
const storeSteps = (
  states: ReadonlyArray<ReadonlyArray<ContainerReceipt>>,
  present: boolean,
): ReadonlyArray<number> => {
  const steps: Array<number> = [];
  let onDisk = 0;
  let exists = present;
  let writes: Array<number> = [];
  const flush = () => {
    const first = writes[0];
    const last = writes[writes.length - 1];
    writes = [];
    if (first === undefined || last === undefined) return;
    if (!exists) {
      steps.push(first);
      onDisk = first;
      exists = true;
      if (last === first) return;
    }
    if (unchanged(states[last] ?? [], states[onDisk] ?? [])) steps.push(last - 1);
    steps.push(last);
    onDisk = last;
  };
  for (let index = 1; index < states.length; index++) {
    const state = states[index] ?? [];
    if (unchanged(state, states[index - 1] ?? [])) continue;
    if (state.length > 0) {
      writes.push(index);
      continue;
    }
    flush();
    steps.push(index);
    onDisk = index;
    exists = false;
  }
  flush();
  return steps;
};

export const updateContainerReceipts = <E, R>(
  workspaceDir: string,
  change: ReceiptChange,
  mutation: ContainerReceiptMutation<E, R>,
) => updateContainerReceiptsSequence(workspaceDir, [change], mutation);

/**
 * Apply `changes` in order under one lock and one locked read, with the same
 * store states, footprint labels and retired created directories as one
 * update per change. Every step after the first re-reads the store under the
 * same hold and applies the changes since the previous step to what it names.
 */
export const updateContainerReceiptsSequence = <E, R>(
  workspaceDir: string,
  changes: ReadonlyArray<ReceiptChange>,
  mutation: ContainerReceiptMutation<E, R>,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const target = containerReceiptPath(path, workspaceDir);
    if (changes.length === 0) return;
    return yield* mutation.withLock(
      target,
      Effect.gen(function* () {
        let current = yield* readContainerReceiptsText(workspaceDir, admittedFileUnderWriteLock);
        const states: Array<ReadonlyArray<ContainerReceipt>> = [current.receipts.entries];
        for (const change of changes) states.push(change(states[states.length - 1] ?? []));
        let applied = 0;
        for (const [position, index] of storeSteps(states, Option.isSome(current.text)).entries()) {
          let entries = states[index] ?? [];
          if (position > 0) {
            current = yield* readContainerReceiptsText(workspaceDir, admittedFileUnderWriteLock);
            entries = current.receipts.entries;
            for (const change of changes.slice(applied, index)) entries = change(entries);
          }
          applied = index;
          yield* entries.length === 0
            ? retireStore(target, current.receipts, mutation)
            : publishStore(workspaceDir, target, current, entries, mutation);
        }
      }),
    );
  });
