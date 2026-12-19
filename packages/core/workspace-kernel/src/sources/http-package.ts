import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as SynchronizedRef from "effect/SynchronizedRef";
import {
  ArtifactPathSchema,
  type ArtifactDigest,
  type HttpArtifactSnapshot,
} from "@agentxm/extension-model/unstable/sources/http-artifact";
import { OperationRequestBudget } from "@agentxm/host-primitives";
import {
  MAX_ARCHIVE_ENTRIES,
  MAX_BUFFERED_ARCHIVE_BYTES,
  withBufferedArchiveBudget,
} from "@agentxm/registry-client";
import { extractExternalArchive } from "../acquisition/index.js";
import { makeThrottledUnitProgress } from "../operations/index.js";
import { downloadHttpArtifact, validateArtifactUrl } from "./http-download.js";
import { SourceNetworkFailure, SourceNotResolvable } from "./errors.js";

/** A package offered directly or by a skill discovery index. */
export interface HttpPackageOffer {
  readonly name: string;
  readonly description?: string;
  readonly format: "skill-md" | "archive" | "files";
  readonly artifacts: ReadonlyArray<{
    readonly url: URL;
    readonly path?: string;
    readonly digest?: ArtifactDigest;
  }>;
}

const invalid = (detail: string) => new SourceNotResolvable({ category: "validation", detail });

const archiveFormat = (
  urls: ReadonlyArray<URL>,
  contentType: string | undefined,
  bytes: Uint8Array,
) => {
  // Some publishers describe the inner tar. Select one bounded decoder for the verified bytes.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b && bytes[2] === 0x08)
    return Effect.succeed("tar.gz" as const);
  const mime = contentType?.split(";")[0]?.trim().toLowerCase();
  if (mime === "application/zip") return Effect.succeed("zip" as const);
  if (mime === "application/x-tar") return Effect.succeed("tar" as const);
  if (mime === "application/gzip" || mime === "application/x-gzip")
    return Effect.succeed("tar.gz" as const);
  for (const url of urls) {
    const pathname = url.pathname.toLowerCase();
    if (pathname.endsWith(".zip")) return Effect.succeed("zip" as const);
    if (pathname.endsWith(".tar.gz") || pathname.endsWith(".tgz"))
      return Effect.succeed("tar.gz" as const);
    if (pathname.endsWith(".tar")) return Effect.succeed("tar" as const);
  }
  return Effect.fail(invalid("Archive URL and media type do not identify ZIP, tar, or gzip tar"));
};

/**
 * Validate the complete inventory before requesting files or writing package content.
 * Returns the decoded paths in input order so the caller stages exactly what was validated.
 */
const validateFileInventory = (artifacts: HttpPackageOffer["artifacts"], maxEntries: number) =>
  Effect.gen(function* () {
    if (artifacts.length === 0 || artifacts.length > maxEntries)
      return yield* invalid("HTTP file inventory exceeds the supported entry count");
    const seen = new Set<string>();
    const retained = new Map<string, string>();
    const decoded: Array<
      HttpPackageOffer["artifacts"][number] & { path: typeof ArtifactPathSchema.Type }
    > = [];
    for (const item of artifacts) {
      yield* validateArtifactUrl(item.url);
      const path = yield* Schema.decodeUnknownEffect(ArtifactPathSchema)(item.path).pipe(
        Effect.mapError(() => invalid("HTTP file inventory contains an unsafe path")),
      );
      const segments = path.split("/");
      for (let depth = 1; depth <= segments.length; depth++) {
        const prefix = segments.slice(0, depth).join("/");
        const key = prefix.normalize("NFC").toLocaleLowerCase("en-US");
        const prior = retained.get(key);
        if (prior !== undefined && prior !== prefix)
          return yield* invalid("HTTP file inventory contains colliding parent paths");
        retained.set(key, prefix);
        if (retained.size > maxEntries)
          return yield* invalid(
            "HTTP file inventory exceeds the entry count including implicit directories",
          );
      }
      const folded = path.normalize("NFC").toLocaleLowerCase("en-US");
      if (seen.has(folded)) return yield* invalid("HTTP file inventory contains duplicate paths");
      seen.add(folded);
      decoded.push({ ...item, path });
    }
    if (!decoded.some((file) => file.path === "SKILL.md"))
      return yield* invalid("HTTP file inventory is missing SKILL.md");
    for (const file of seen) {
      const parts = file.split("/");
      for (let length = 1; length < parts.length; length++) {
        const parent = parts.slice(0, length).join("/");
        if (seen.has(parent))
          return yield* invalid("HTTP file inventory places a file below another file");
      }
    }
    return decoded;
  });

const writeArtifact = (directory: string, relative: string, bytes: Uint8Array) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const target = path.join(directory, relative);
    yield* fs.makeDirectory(path.dirname(target), { recursive: true });
    yield* fs.writeFile(target, bytes, { flag: "wx" });
  });

const scratchDirectory = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  return yield* Effect.acquireRelease(
    fs.makeTempDirectory({ prefix: "axm-http-package-" }),
    (directory) => fs.remove(directory, { recursive: true }).pipe(Effect.ignore),
  );
});

/** Replays use their accepted format even if the publisher has changed the media type. */
const stageArtifact = Effect.fnUntraced(function* (
  directory: string,
  artifact: HttpPackageOffer["artifacts"][number],
  format: Exclude<HttpArtifactSnapshot["format"], "files"> | "archive",
  maxEntries: number,
  maxBytes: number,
) {
  const downloaded = yield* downloadHttpArtifact(artifact.url, {
    ...(artifact.digest === undefined ? {} : { digest: artifact.digest }),
    maxBytes,
  });
  const selected =
    format === "archive"
      ? yield* archiveFormat(
          [artifact.url, downloaded.url],
          downloaded.contentType,
          downloaded.bytes,
        )
      : format;
  if (selected === "skill-md") yield* writeArtifact(directory, "SKILL.md", downloaded.bytes);
  else yield* extractExternalArchive(downloaded.bytes, selected, directory, { maxEntries });
  return {
    format: selected,
    url: artifact.url,
    digest: downloaded.digest,
  } satisfies HttpArtifactSnapshot;
}, withBufferedArchiveBudget);

const stageInventory = Effect.fnUntraced(function* (
  artifacts: HttpPackageOffer["artifacts"],
  maxEntries: number,
  maxBytes: number,
) {
  const decoded = yield* validateFileInventory(artifacts, maxEntries);
  const directory = yield* scratchDirectory;
  const budget = yield* Effect.serviceOption(OperationRequestBudget);
  const remainingBytes = yield* Ref.make(maxBytes);
  const finished = yield* SynchronizedRef.make(0);
  const report = yield* makeThrottledUnitProgress({ unit: "files" });
  yield* report(0, decoded.length);
  const stageFile = Effect.fnUntraced(function* (artifact: (typeof decoded)[number]) {
    const downloaded = yield* downloadHttpArtifact(artifact.url, {
      ...(artifact.digest === undefined ? {} : { digest: artifact.digest }),
      maxBytes,
      remainingBytes,
    });
    yield* writeArtifact(directory, artifact.path, downloaded.bytes);
    return { path: artifact.path, url: artifact.url, digest: downloaded.digest };
  }, withBufferedArchiveBudget);
  // Workers can finish out of order. Serialize the measurements and let forEach
  // assemble the lockfile inventory in the publisher's original order.
  const completed = SynchronizedRef.updateEffect(finished, (n) =>
    Effect.as(report(n + 1, decoded.length), n + 1),
  );
  const files = yield* Effect.forEach(
    decoded,
    (artifact) => stageFile(artifact).pipe(Effect.tap(() => completed)),
    { concurrency: Option.isSome(budget) ? budget.value.capacity : 1 },
  );
  return { directory, snapshot: { format: "files", files } satisfies HttpArtifactSnapshot };
});

/** Acquire one offer into a scoped tree, retaining a replayable digest for every input. */
export const acquireHttpOffer = (
  offer: HttpPackageOffer,
  options: { readonly maxEntries?: number; readonly maxBytes?: number } = {},
) =>
  Effect.gen(function* () {
    const maxEntries = Math.min(options.maxEntries ?? MAX_ARCHIVE_ENTRIES, MAX_ARCHIVE_ENTRIES);
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1)
      return yield* invalid("HTTP discovery exceeds the retained entry limit");
    const maxBytes = Math.min(
      options.maxBytes ?? MAX_BUFFERED_ARCHIVE_BYTES,
      MAX_BUFFERED_ARCHIVE_BYTES,
    );
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1)
      return yield* invalid("HTTP discovery requires a positive byte limit");
    if (offer.format === "files")
      return yield* stageInventory(offer.artifacts, maxEntries, maxBytes);
    const artifact = offer.artifacts[0];
    if (artifact === undefined || offer.artifacts.length !== 1)
      return yield* invalid("Single-artifact package requires exactly one download");
    const directory = yield* scratchDirectory;
    const snapshot = yield* stageArtifact(directory, artifact, offer.format, maxEntries, maxBytes);
    return { directory, snapshot };
  }).pipe(
    Effect.catchTags({
      PlatformError: (cause) =>
        Effect.fail(
          new SourceNetworkFailure({ detail: "Could not stage HTTP source content", cause }),
        ),
      ExternalArchiveInvalid: (cause) => Effect.fail(invalid(cause.detail)),
    }),
  );

/** Replay accepted artifact inputs; discovery indexes and their current offers are not consulted. */
export const acquireAcceptedHttpPackage = (snapshot: HttpArtifactSnapshot) =>
  Effect.gen(function* () {
    if (snapshot.format === "files")
      return yield* stageInventory(snapshot.files, MAX_ARCHIVE_ENTRIES, MAX_BUFFERED_ARCHIVE_BYTES);
    const directory = yield* scratchDirectory;
    yield* stageArtifact(
      directory,
      snapshot,
      snapshot.format,
      MAX_ARCHIVE_ENTRIES,
      MAX_BUFFERED_ARCHIVE_BYTES,
    );
    return { directory, snapshot };
  }).pipe(
    Effect.catchTags({
      PlatformError: (cause) =>
        Effect.fail(
          new SourceNetworkFailure({
            detail: "Could not stage accepted HTTP source content",
            cause,
          }),
        ),
      ExternalArchiveInvalid: (cause) => Effect.fail(invalid(cause.detail)),
    }),
  );
