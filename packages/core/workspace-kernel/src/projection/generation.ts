import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Effect from "effect/Effect";
import {
  digestSelectedWorkspaceText,
  makeSelectedSourceHash,
  ProjectionDigestSchema,
  type ProjectionDigest,
  type RecordedManagedOutputRow,
} from "../workspace-state/index.js";

const generationHash = makeSelectedSourceHash();
const outputHash = makeSelectedSourceHash();

/**
 * Input-only generation digest over explicitly selected authoritative inputs.
 * The rendered projection and any format tag are deliberately not inputs; the
 * projection format is versioned by the kind's lockfile contract instead.
 */
export const projectionGeneration = (
  parts: ReadonlyArray<string>,
  source?: string,
): Effect.Effect<ProjectionDigest> =>
  generationHash(JSON.stringify(parts), source).pipe(
    Effect.map((digest) => ProjectionDigestSchema.make(`sha256:${digest}`)),
  );

/** Digest of the exact bytes AXM wrote for one projection unit. */
export const managedOutputDigest = (
  bytes: string,
  source?: string | { readonly fileSystem: FileSystem.FileSystem; readonly path: string },
): Effect.Effect<ProjectionDigest> => {
  const published = typeof source === "string" ? undefined : source;
  const calculate = outputHash(bytes, typeof source === "string" ? source : source?.path);
  const digest =
    published === undefined
      ? calculate
      : digestSelectedWorkspaceText(published.fileSystem, published.path, bytes, calculate);
  return Effect.map(digest, (hash) => ProjectionDigestSchema.make(`sha256:${hash}`));
};

/**
 * A unit is current when it is present and its recorded row carries the same
 * generation under the current contract. The unit's bytes are never read.
 */
export const projectionIsCurrent = (
  recorded: Option.Option<RecordedManagedOutputRow>,
  gen: ProjectionDigest,
  present: boolean,
): boolean => present && Option.exists(recorded, (entry) => !entry.stale && entry.row.gen === gen);
