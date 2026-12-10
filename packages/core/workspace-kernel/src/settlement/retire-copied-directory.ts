import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  copiedDirectoryReceiptPath,
  readCopiedDirectory,
  resolveObservedNativeEntry,
  selectOwnedCopiedDirectory,
  unchangedCopiedFiles,
  unchangedCopiedLinks,
} from "../locations/index.js";
import { retireWorkspacePath } from "./retirement.js";

/** A receipt grants withdrawal of its unchanged members. Only an empty, still-owned
 * directory may be retired; the native removal or journal rechecks that condition. */
export const retireCopiedDirectory = Effect.fnUntraced(function* (directory: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const current = yield* readCopiedDirectory(directory);
  if (Option.isNone(current)) return false;
  const receipt = current.value;
  for (const file of yield* unchangedCopiedFiles(directory, receipt))
    yield* retireWorkspacePath(file);
  for (const link of yield* unchangedCopiedLinks(directory, receipt))
    yield* retireWorkspacePath(link);

  const retireEmpty = (target: string, expected: typeof receipt.identity) =>
    Effect.gen(function* () {
      const selected = yield* selectOwnedCopiedDirectory(target, expected);
      if (Option.isSome(selected) && (yield* fs.readDirectory(target)).length === 0)
        yield* retireWorkspacePath(selected.value, { emptyOnly: true });
    });
  for (const child of [...receipt.directories].sort(
    (left, right) => right.path.length - left.path.length,
  ))
    yield* retireEmpty(path.join(directory, child.path), child.identity);
  const proof = yield* resolveObservedNativeEntry(yield* copiedDirectoryReceiptPath(directory));
  if (proof.address.kind === "file") yield* retireWorkspacePath(proof);
  yield* retireEmpty(directory, receipt.identity);
  return true;
});
