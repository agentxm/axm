/**
 * Discovering retained source components from accepted package authority.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import { fromFileLocation } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";

import { isGlobPattern } from "@agentxm/extension-model/unstable/extensions/name-patterns";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  toExtensionTypePlural,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import {
  gitRepositoryKey,
  gitViewContains,
} from "@agentxm/extension-model/unstable/sources/forge-grammar";
import type { GitSource, Source } from "@agentxm/extension-model/unstable/sources/types";
import {
  WorkspaceLocation,
  acquiredRootStatus,
  preservePackageAdvice,
  computeExtensionPathsForLayout,
  extensionPathSourceFromLockEntry,
  observeMaterializedTreeIntegrity,
  LockfileReader,
  retainedPackageBindings,
  retainedPackageKeyForRef,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  SourceHostProviders,
  pluginMcpPackageName,
  bindHttpPackageRef,
} from "@agentxm/workspace-kernel/sources";
import { installRefused } from "@agentxm/workspace-kernel/operations";
import { sourceResolutionRefused } from "@agentxm/workspace-kernel/reconciliation";
import { matchesInstallSelector } from "./selection.js";

const retainedPackageExists = (root: string, entry: { readonly treeIntegrity: string }) =>
  Effect.gen(function* () {
    const status = yield* acquiredRootStatus(root);
    if (status === "missing") return false;
    if (
      status === "directory" &&
      Option.contains(
        yield* Effect.option(observeMaterializedTreeIntegrity(root)),
        entry.treeIntegrity,
      )
    )
      return true;
    return yield* installRefused({
      category: "conflict",
      detail: `The retained package at ${root} has changed. ${preservePackageAdvice}`,
    });
  });

/** Discover additional components of retained Git packages at their accepted commits. */
const findRetainedGitComponents = (source: GitSource, type: ExtensionType) =>
  Effect.gen(function* () {
    const sources = yield* SourceHostProviders;
    const location = yield* WorkspaceLocation;
    const path = yield* Path.Path;
    const layout = yield* Ref.get(location.layout);
    const lock = yield* LockfileReader.lockfile.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "conflict",
          detail: "Accepted package resolutions could not be read",
          cause,
        }),
      ),
    );
    const seen = new Set<string>();
    const refs: ExtensionRef[] = [];
    const repository = gitRepositoryKey(source.url);
    const requestedRoot = Option.getOrElse(source.subPath, () => ".");
    for (const binding of retainedPackageBindings(lock)) {
      const entry = binding.entry;
      if (
        entry.source.type !== "git" ||
        !("commit" in entry.resolved) ||
        gitRepositoryKey(entry.source.url) !== repository ||
        (Option.isSome(source.ref) && source.ref.value !== entry.source.revision) ||
        seen.has(binding.packageKey)
      )
        continue;
      const root = entry.source.distribution?.packageRoot ?? entry.source.path ?? ".";
      if (!gitViewContains(requestedRoot, root) && !gitViewContains(root, requestedRoot)) continue;
      seen.add(binding.packageKey);
      const canonical = computeExtensionPathsForLayout(
        path.join,
        layout,
        extensionPathSourceFromLockEntry(entry),
        toExtensionTypePlural(binding.type),
        entry.identity.name,
      ).canonicalPath;
      if (yield* retainedPackageExists(canonical, entry)) {
        const found = yield* sources
          .find(
            { type: "local", path: canonical },
            { type, names: [], owner: Option.none(), versionRange: Option.none() },
          )
          .pipe(Effect.mapError(sourceResolutionRefused));
        for (const ref of found) {
          if (ref.refType !== "local") continue;
          const component =
            path.relative(canonical, fromFileLocation(ref.location)).split(path.sep).join("/") ||
            ".";
          if (component !== (ref.distribution?.componentPath ?? ".")) continue;
          const sourcePath =
            component === "." ? root : root === "." ? component : `${root}/${component}`;
          if (!gitViewContains(requestedRoot, sourcePath)) continue;
          refs.push({
            ...ref,
            refType: "git-hosted",
            source: {
              type: "git",
              url: entry.source.url,
              ref: Option.fromUndefinedOr(entry.source.revision),
              subPath: root === "." ? Option.none() : Option.some(root),
            },
            sourcePath,
            gitCommitSha: entry.resolved.commit,
            gitTreeSha: entry.resolved.tree,
            ...(ref.distribution === undefined
              ? {}
              : { distribution: { ...ref.distribution, packageRoot: root } }),
            ...(ref.type === "mcp-server" && ref.nativeComponent !== undefined
              ? {
                  name: pluginMcpPackageName({
                    type: "git",
                    url: entry.source.url,
                    packageRoot: root,
                  }),
                }
              : {}),
          });
        }
        continue;
      }
      const found = yield* sources
        .find(
          {
            type: "git",
            url: entry.source.url,
            ref: Option.some(entry.resolved.commit),
            subPath: root === "." ? Option.none() : Option.some(root),
          },
          { type, names: [], owner: Option.none(), versionRange: Option.none() },
        )
        .pipe(Effect.mapError((cause) => sourceResolutionRefused(cause)));
      for (const ref of found)
        if (
          ref.refType === "git-hosted" &&
          retainedPackageKeyForRef(ref) === binding.packageKey &&
          gitViewContains(requestedRoot, ref.sourcePath ?? root)
        )
          refs.push({
            ...ref,
            source: { ...ref.source, ref: Option.fromUndefinedOr(entry.source.revision) },
          });
    }
    return refs;
  });

/** Read an already retained payload before consulting a mutable local or HTTP source. */
export const findRetainedSourceComponents = (source: Source, type: ExtensionType) =>
  Effect.gen(function* () {
    if (source.type === "git") return yield* findRetainedGitComponents(source, type);
    if (source.type !== "local" && source.type !== "http") return [];
    const sources = yield* SourceHostProviders;
    const location = yield* WorkspaceLocation;
    const path = yield* Path.Path;
    const layout = yield* Ref.get(location.layout);
    const lock = yield* LockfileReader.lockfile.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "conflict",
          detail: "Accepted package resolutions could not be read",
          cause,
        }),
      ),
    );
    const seen = new Set<string>();
    const refs: ExtensionRef[] = [];
    for (const binding of retainedPackageBindings(lock)) {
      const entry = binding.entry;
      if (seen.has(binding.packageKey)) continue;
      if (entry.source.type !== "path" && entry.source.type !== "http") continue;
      const descriptor = entry.source.distribution;
      const component = descriptor?.componentPath ?? ".";
      const suffix = component === "." ? "" : `/${component}`;
      const packageRoot =
        entry.source.type === "http"
          ? (descriptor?.packageRoot ?? entry.source.path)
          : suffix !== "" && entry.source.path.endsWith(suffix)
            ? entry.source.path.slice(0, -suffix.length) || "."
            : entry.source.path;
      if (source.type === "local") {
        if (entry.source.type !== "path") continue;
        const absolute = path.resolve(location.baseDir, packageRoot);
        const requested = path.resolve(location.baseDir, source.path);
        if (
          absolute !== requested &&
          !absolute.startsWith(`${requested}${path.sep}`) &&
          !requested.startsWith(`${absolute}${path.sep}`)
        )
          continue;
      } else if (
        entry.source.type !== "http" ||
        source.url.href !== entry.source.url.href ||
        source.kind !== entry.source.kind ||
        (source.entry !== undefined && source.entry !== entry.source.entry)
      )
        continue;
      seen.add(binding.packageKey);
      const canonical = computeExtensionPathsForLayout(
        path.join,
        layout,
        extensionPathSourceFromLockEntry(entry),
        toExtensionTypePlural(binding.type),
        entry.identity.name,
      ).canonicalPath;
      let discoveryRoot: string = canonical;
      if (!(yield* retainedPackageExists(canonical, entry))) {
        if (entry.source.type !== "path")
          return yield* installRefused({
            category: "conflict",
            detail: "The retained package must be restored before adding a component",
          });
        const original = path.resolve(location.baseDir, packageRoot);
        const originalIntegrity = yield* Effect.option(observeMaterializedTreeIntegrity(original));
        if (Option.isNone(originalIntegrity) || originalIntegrity.value !== entry.treeIntegrity)
          return yield* installRefused({
            category: "conflict",
            detail:
              "Neither the retained package nor the local source contains the accepted snapshot",
          });
        discoveryRoot = original;
      }
      const found = yield* sources
        .find(
          { type: "local", path: discoveryRoot },
          {
            type,
            names: [],
            owner: Option.none(),
            versionRange: Option.none(),
          },
        )
        .pipe(Effect.mapError((cause) => sourceResolutionRefused(cause)));
      for (const ref of found) {
        if (ref.refType !== "local") continue;
        const selected =
          path.relative(discoveryRoot, fromFileLocation(ref.location)).split(path.sep).join("/") ||
          ".";
        if (selected !== (ref.distribution?.componentPath ?? ".")) continue;
        const sourcePath =
          selected === "."
            ? packageRoot
            : packageRoot === "."
              ? selected
              : `${packageRoot}/${selected}`;
        const distribution =
          ref.distribution === undefined
            ? undefined
            : { ...ref.distribution, packageRoot: descriptor?.packageRoot ?? packageRoot };
        if (source.type === "local")
          refs.push({
            ...ref,
            source,
            sourcePath,
            ...(ref.type === "mcp-server" && ref.nativeComponent !== undefined
              ? {
                  name: pluginMcpPackageName({
                    type: "local",
                    path: path.resolve(location.baseDir, packageRoot),
                  }),
                  source: {
                    type: "local" as const,
                    path: path.resolve(location.baseDir, packageRoot),
                  },
                }
              : {}),
            sourceRelativePath:
              path
                .relative(
                  path.resolve(location.baseDir, source.path),
                  path.resolve(location.baseDir, sourcePath),
                )
                .split(path.sep)
                .join("/") || ".",
            ...(distribution === undefined ? {} : { distribution }),
          });
        else if (entry.source.type === "http" && "format" in entry.resolved) {
          if (ref.type === "mcp-server" && ref.owner === undefined) continue;
          const acceptedSource = {
            ...source,
            ...(entry.source.entry === undefined ? {} : { entry: entry.source.entry }),
          };
          const retained = {
            ...bindHttpPackageRef(ref, acceptedSource, entry.resolved, packageRoot),
            // Sibling selection changes the component path, not the accepted package identity.
            source: acceptedSource,
          };
          // One retained package does not enumerate sibling packages in the accepted archive.
          refs.push(retained.type === "pack" ? { ...retained, sourceMembers: [] } : retained);
        }
      }
    }
    return refs;
  });

/** Selectors already present in an accepted package need no mutable upstream discovery. */
export const retainedSelectionSatisfied = (
  refs: ReadonlyArray<ExtensionRef>,
  names: ReadonlyArray<string>,
): boolean =>
  names.length > 0 &&
  names.every(
    (name) => !isGlobPattern(name) && refs.some((ref) => matchesInstallSelector(ref, name)),
  );

export const mergeRetainedSourceRefs = (
  retained: ReadonlyArray<ExtensionRef>,
  fresh: ReadonlyArray<ExtensionRef>,
) => {
  const keys = new Set(
    retained.flatMap((ref) => (ref.refType === "workspace" ? [] : [retainedPackageKeyForRef(ref)])),
  );
  return [
    ...retained,
    ...fresh.filter(
      (ref) => ref.refType === "workspace" || !keys.has(retainedPackageKeyForRef(ref)),
    ),
  ];
};
