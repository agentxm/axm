import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";
import { extensionTypeForManifestFilename } from "@agentxm/extension-model/unstable/extensions/common";
import {
  canonicalPackageUrl,
  isPackageKey,
  isPackageResourcePath,
} from "@agentxm/extension-model/unstable/sources/types";

import {
  MAX_ACQUIRED_TREE_BYTES,
  MAX_ACQUIRED_TREE_ENTRIES,
  OperationScratchBudget,
} from "../acquisition/index.js";
import { validateContainedLink } from "../locations/index.js";
import { SourceNotResolvable } from "./errors.js";
import {
  packageFailure,
  safePackageMember,
  type PackageContent,
  type PackageContentAdapter,
} from "./package-content.js";
import { retainOnSuccess } from "./shared-acquisitions.js";

export const PackageContentAdapters = Context.Reference<ReadonlyArray<PackageContentAdapter>>(
  "@agentxm/workspace-kernel/sources/PackageContentAdapters",
  { defaultValue: () => [] },
);

const entryFile = (name: string) =>
  name.toLowerCase() === "skill.md" ||
  extensionTypeForManifestFilename(name.toLowerCase()) !== undefined;

/** Materialize only the selected subtree. No links exist while writing directory/file paths. */
const capture = Effect.fnUntraced(function* (
  content: PackageContent,
  selected: string,
  directory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* content.inspect(selected);
  if (root?.kind !== "directory")
    return yield* packageFailure(
      selected,
      root === undefined ? "missing" : "unsafe",
      "Select an ordinary package directory",
    );
  const pending = [{ from: selected, to: directory }];
  const links: Array<{ target: string; value: string; relative: string }> = [];
  let bytes = 0;
  let entries = 0;
  const count = (file: string, length: number) => {
    bytes += length;
    return bytes > MAX_ACQUIRED_TREE_BYTES
      ? Effect.fail(
          packageFailure(file, "limit", `Package exceeds ${MAX_ACQUIRED_TREE_BYTES} bytes`),
        )
      : Effect.void;
  };
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) break;
    const names = yield* content.list(current.from);
    entries += names.length;
    if (entries > MAX_ACQUIRED_TREE_ENTRIES)
      return yield* packageFailure(
        current.from,
        "limit",
        `Package exceeds ${MAX_ACQUIRED_TREE_ENTRIES} entries`,
      );
    const distinct = new Set<string>();
    for (const name of names) {
      const folded = name.normalize("NFC").toLowerCase();
      if (!safePackageMember(name) || distinct.has(folded))
        return yield* packageFailure(current.from, "unsafe", "Invalid or colliding package entry");
      distinct.add(folded);
      const relative = current.from === "." ? name : `${current.from}/${name}`;
      const target = path.join(current.to, name);
      const entry = yield* content.inspect(relative);
      if (!entry)
        return yield* packageFailure(relative, "changed", "A listed package entry is missing");
      if (entry.kind !== "file" && entryFile(name))
        return yield* packageFailure(
          relative,
          "unsafe",
          "A package entry document must be a regular file",
        );
      switch (entry.kind) {
        case "directory":
          yield* fs.makeDirectory(target);
          pending.push({ from: relative, to: target });
          break;
        case "link":
          if (
            !entry.target ||
            /^[\\/]|^[a-z]:|[\\\p{Cc}]/iu.test(entry.target) ||
            (folded === "src" &&
              names.some((member) => extensionTypeForManifestFilename(member) !== undefined))
          )
            return yield* packageFailure(
              relative,
              "unsafe",
              "Expected a relocatable payload link or ordinary source directory",
            );
          yield* count(relative, new TextEncoder().encode(entry.target).byteLength);
          links.push({ target, value: entry.target, relative });
          break;
        case "file": {
          const mode = entry.mode & 0o777;
          yield* content.read(relative).pipe(
            Stream.tap((chunk) => count(relative, chunk.byteLength)),
            Stream.run(fs.sink(target, { mode, flag: "wx" })),
          );
          yield* fs.chmod(target, mode);
          break;
        }
      }
    }
  }
  for (const { value, target } of links) yield* fs.symlink(value, target);
  for (const { value, target, relative } of links)
    yield* validateContainedLink(directory, target, value).pipe(
      Effect.mapError(() =>
        packageFailure(relative, "unsafe", "Payload link escapes the selected directory"),
      ),
    );
  return { entries, bytes };
});

interface ExpectedSoftware {
  readonly identity?: string | undefined;
  readonly snapshot?: string | undefined;
}

const acquire = Effect.fnUntraced(function* (
  projectDir: string,
  type: string,
  key: string,
  selected: string,
  expected: ExpectedSoftware = {},
) {
  const adapters = yield* PackageContentAdapters;
  const matches = adapters.filter((adapter) => adapter.type === type);
  const adapter = matches[0];
  if (!adapter || matches.length !== 1)
    return yield* packageFailure(
      selected,
      "unsupported",
      "Package content access requires one registered adapter for this ecosystem",
    );
  if (!isPackageKey(key) || !isPackageResourcePath(selected) || !adapter.acceptsKey(key))
    return yield* packageFailure(
      selected,
      "invalid",
      "Invalid package dependency key or relative directory",
    );
  const observations = yield* adapter.detect(projectDir, key);
  const observation = observations[0];
  if (
    !observation ||
    observations.length !== 1 ||
    observation.declaration.name !== key ||
    observation.type !== type ||
    observation.purl.type !== type
  )
    return yield* packageFailure(
      selected,
      "missing",
      "A unique direct dependency with this key is required",
    );
  const { resolution, purl } = observation;
  if (resolution.state !== "resolved")
    return yield* packageFailure(
      selected,
      "missing",
      resolution.reason ?? "Direct dependency is not installed",
    );
  if (!purl.name || !purl.version || !resolution.open)
    return yield* packageFailure(
      selected,
      "unsupported",
      "The package cannot provide exact content",
    );
  const { version: _version, ...base } = purl;
  const identity = canonicalPackageUrl(base);
  if (expected.identity !== undefined && expected.identity !== identity)
    return yield* packageFailure(
      selected,
      "changed",
      `Dependency ${key} changed identity from ${expected.identity} to ${identity}`,
    );
  if (expected.snapshot !== undefined && expected.snapshot !== canonicalPackageUrl(purl))
    return yield* packageFailure(
      selected,
      "changed",
      `Dependency ${key} no longer matches ${expected.snapshot}. Restore the accepted release or explicitly update.`,
    );
  const fallbackName =
    selected === "." ? resolution.fallbackName : selected.slice(selected.lastIndexOf("/") + 1);
  if (!safePackageMember(fallbackName))
    return yield* packageFailure(selected, "invalid", "Invalid package fallback name");
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const budget = yield* Effect.serviceOption(OperationScratchBudget);
  const reservation = Option.isSome(budget)
    ? yield* budget.value.reserve(MAX_ACQUIRED_TREE_BYTES)
    : undefined;
  const scratch = yield* fs.makeTempDirectoryScoped({ prefix: "axm-embedded-" });
  const directory = path.join(scratch, fallbackName);
  yield* fs.makeDirectory(directory);
  const size = yield* Effect.scoped(
    Effect.flatMap(resolution.open, (content) => capture(content, selected, directory)),
  );
  if (reservation) yield* reservation.settle(size.bytes);
  return { directory, purl, identity, fallbackName, ...size };
});

/** A new observation for every acquisition or revalidation. Only AXM's scratch survives the read. */
export const stagePackageContent = Effect.fn("packages.stage")(function* (
  projectDir: string,
  type: string,
  key: string,
  selected: string,
  expected: ExpectedSoftware = {},
) {
  return yield* retainOnSuccess(
    yield* Effect.scope,
    acquire(projectDir, type, key, selected, expected),
  ).pipe(
    Effect.mapError(
      (cause) =>
        new SourceNotResolvable({
          category:
            cause._tag === "PackageContentError" && cause.reason === "changed"
              ? "conflict"
              : "validation",
          detail:
            `Cannot acquire package:${type}/${key}//${selected}. ` +
            (cause._tag === "PackageContentError"
              ? `${cause.path}: ${cause.detail}`
              : cause._tag === "OperationScratchLimitExceeded"
                ? "Operation scratch limit exceeded"
                : "Could not stage package resources"),
          recover:
            "Restore the declared dependency and check its directory, or select a different source.",
          cause,
        }),
    ),
  );
});
