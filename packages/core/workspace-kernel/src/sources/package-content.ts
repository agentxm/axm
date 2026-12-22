import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import type { PackageType } from "@agentxm/extension-model/unstable/packaging/package-type";
import type { PackageUrlParts } from "@agentxm/extension-model/unstable/packaging/package-url";

import { MAX_ACQUIRED_TREE_BYTES, MAX_ACQUIRED_TREE_ENTRIES } from "../acquisition/index.js";

/** Diagnostics contain logical names only. A partial listing can inform discovery, never acquisition. */
export class PackageContentError extends Data.TaggedError("PackageContentError")<{
  readonly reason:
    | "missing"
    | "unsupported"
    | "invalid"
    | "unreadable"
    | "unsafe"
    | "limit"
    | "changed"
    | "incomplete";
  readonly path: string;
  readonly detail: string;
  readonly partial?: ReadonlyArray<string>;
  /** Independently observed dependencies when other declaration sections were invalid. */
  readonly observations?: ReadonlyArray<PackageObservation>;
}> {}

type PackageEntry =
  | { readonly kind: "directory" }
  | { readonly kind: "file"; readonly mode: number; readonly size?: number }
  | { readonly kind: "link"; readonly target: string };

/** An adapter's scoped handle. Implementations must never dereference a payload link. */
export interface PackageResources {
  readonly inspect: (path: string) => Effect.Effect<PackageEntry | undefined, PackageContentError>;
  readonly list: (path: string) => Stream.Stream<string, PackageContentError>;
  readonly read: (path: string) => Stream.Stream<Uint8Array, PackageContentError>;
}

export interface PackageContent {
  readonly inspect: PackageResources["inspect"];
  readonly list: (path: string) => Effect.Effect<ReadonlyArray<string>, PackageContentError>;
  readonly readText: (path: string) => Effect.Effect<string, PackageContentError>;
  readonly read: PackageResources["read"];
}

type Host = FileSystem.FileSystem | Path.Path;

export interface PackageObservation {
  readonly type: PackageType;
  readonly purl: PackageUrlParts;
  readonly source: string;
  readonly declaration: { readonly name: string; readonly specifier: string };
  readonly resolution:
    | { readonly state: "unavailable"; readonly reason?: string }
    | {
        readonly state: "resolved";
        readonly metadata: Readonly<Record<string, unknown>>;
        readonly instance: string;
        readonly fallbackName: string;
        readonly open?: Effect.Effect<PackageContent, PackageContentError, Host | Scope.Scope>;
      };
}

export interface PackageContentAdapter {
  readonly type: PackageType;
  readonly acceptsKey: (key: string) => boolean;
  /** Passing one key must reobserve the declaration, without searching other dependencies. */
  readonly detect: (
    projectDir: string,
    key?: string,
  ) => Effect.Effect<ReadonlyArray<PackageObservation>, PackageContentError, Host>;
}

export const packageFailure = (
  path: string,
  reason: PackageContentError["reason"],
  detail: string,
) => new PackageContentError({ path, reason, detail });

const unsafe = (path: string) =>
  packageFailure(path, "unsafe", "Invalid or colliding package entry");
const overLimit = (path: string) =>
  packageFailure(
    path,
    "limit",
    `Package exceeds ${MAX_ACQUIRED_TREE_ENTRIES} entries or ${MAX_ACQUIRED_TREE_BYTES} bytes`,
  );

// Portable payload member, including asset names which need not be locator segments.
export const safePackageMember = (name: string) =>
  name.length > 0 &&
  name !== "." &&
  name !== ".." &&
  !/[\p{Cc}\\/:*?"<>|]|[ .]$/u.test(name) &&
  !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/iu.test(name);

const safePath = (path: string) => path === "." || path.split("/").every(safePackageMember);

/** One read phase. Account for actual bytes even when metadata understates a length. */
export const boundedPackageContent = (resources: PackageResources): PackageContent => {
  let entries = 0;
  let bytes = 0;
  const inspect = (path: string) =>
    safePath(path) ? resources.inspect(path) : Effect.fail(unsafe(path));
  const list = (path: string) =>
    Effect.gen(function* () {
      const entry = yield* inspect(path);
      if (entry === undefined) return [];
      if (entry.kind !== "directory") return yield* unsafe(path);
      const seen = new Map<string, string | undefined>();
      let invalid = false;
      const failure = yield* resources.list(path).pipe(
        Stream.runForEach((name) => {
          if (++entries > MAX_ACQUIRED_TREE_ENTRIES) return Effect.fail(overLimit(path));
          const key = name.normalize("NFC").toLowerCase();
          if (!safePackageMember(name) || seen.has(key)) {
            invalid = true;
            seen.set(key, undefined);
          } else seen.set(key, name);
          return Effect.void;
        }),
        Effect.match({ onSuccess: () => undefined, onFailure: (error) => error }),
      );
      const names = [...seen.values()].filter((name) => name !== undefined).sort();
      if (failure || invalid) {
        const error = failure ?? unsafe(path);
        return yield* new PackageContentError({
          reason: error.reason,
          path,
          detail: error.detail,
          partial: names,
        });
      }
      return names;
    });
  const read = (path: string) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const entry = yield* inspect(path);
        if (entry === undefined)
          return yield* packageFailure(path, "missing", "Package file is absent");
        if (entry.kind !== "file") return yield* unsafe(path);
        if (
          entry.size !== undefined &&
          (!Number.isSafeInteger(entry.size) ||
            entry.size < 0 ||
            entry.size > MAX_ACQUIRED_TREE_BYTES - bytes)
        )
          return yield* overLimit(path);
        let length = 0;
        return resources.read(path).pipe(
          Stream.mapEffect((chunk) => {
            bytes += chunk.byteLength;
            length += chunk.byteLength;
            if (bytes > MAX_ACQUIRED_TREE_BYTES) return Effect.fail(overLimit(path));
            return Effect.succeed(chunk);
          }),
          Stream.concat(
            Stream.unwrap(
              Effect.suspend(() =>
                entry.size !== undefined && length !== entry.size
                  ? Effect.fail(
                      packageFailure(path, "changed", "Package file length changed during read"),
                    )
                  : Effect.succeed(Stream.empty),
              ),
            ),
          ),
        );
      }),
    );
  const readText = (path: string) =>
    Effect.gen(function* () {
      const decoder = new TextDecoder("utf-8", { fatal: true });
      const text: string[] = [];
      const decode = (chunk?: Uint8Array) =>
        Effect.try({
          try: () => text.push(decoder.decode(chunk, { stream: chunk !== undefined })),
          catch: () => packageFailure(path, "invalid", "Package text is not UTF-8"),
        });
      yield* read(path).pipe(Stream.runForEach(decode));
      yield* decode();
      return text.join("");
    });
  return { inspect, list, read, readText };
};
