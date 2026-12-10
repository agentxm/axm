import { isNotFound } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";

/** Effect preserves native inode precision through its bigint filesystem contract. */
export const nativeInode = (info: FileSystem.File.Info) =>
  info.ino.pipe(
    Option.filter((inode) => inode > 0n),
    Option.map(String),
  );

/** Native object identity shared by snapshot classification and publication readback. */
export const nativeEntryIdentity = (info: FileSystem.File.Info): Option.Option<string> => {
  const inode = nativeInode(info);
  if (Option.isNone(inode) || Option.isNone(info.birthtime)) return Option.none();
  return Option.some(`${info.dev}:${inode.value}:${info.birthtime.value.getTime()}:${info.mode}`);
};

/**
 * The followed stat that a resolution made of an entry's referent, as plain
 * values. It describes the same object `referentPath` names.
 */
export interface NativeReferentObservation {
  readonly type: FileSystem.File.Type;
  readonly device: string;
  readonly inode: string | undefined;
  /** Milliseconds; undefined where the host reports no birth time. */
  readonly birthtime: number | undefined;
  readonly mode: number;
}

/** The plain identity values of one followed stat. */
export const observeNativeReferent = (info: FileSystem.File.Info): NativeReferentObservation => ({
  type: info.type,
  device: info.dev.toString(),
  inode: Option.getOrUndefined(nativeInode(info)),
  birthtime: Option.getOrUndefined(Option.map(info.birthtime, (time) => time.getTime())),
  mode: info.mode,
});

/** Identity of the link itself, including dangling links; never its referent. */
export const nativeLinkIdentity = Effect.fnUntraced(function* (target: string) {
  const fs = yield* FileSystem.FileSystem;
  return yield* fs.lstat(target).pipe(
    Effect.map((info) =>
      info.type === "SymbolicLink"
        ? Option.all({ inode: nativeInode(info), birthtime: info.birthtime }).pipe(
            Option.filter(({ birthtime }) => birthtime.getTime() > 0),
            Option.map(({ inode, birthtime }) => ({
              device: info.dev.toString(),
              inode,
              birthtime: birthtime.getTime(),
            })),
          )
        : Option.none(),
    ),
    Effect.catchIf(isNotFound, () => Effect.succeedNone),
  );
});
