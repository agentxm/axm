/** Stable source-package identity and portable placement conflicts. */
import * as Result from "effect/Result";
import type * as Path from "effect/Path";
import { fromFileLocation } from "@agentxm/host-primitives";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  packageSourceForEntry,
  type RetainedPackageSource,
  type Lockfile,
} from "../desired/lockfile/schema.js";
import { lockEntries } from "./entry-accessors.js";
import { acquiredPackageRelativePath } from "./extension-paths.js";
import { type LockEntry, extensionPathSourceFromLockEntry } from "./lock-entry.js";
import { decodeSourceSegment, localPackageRoot, SourceAddressInvalid } from "./source-address.js";

/**
 * Stable in-memory package identity. It excludes selectors, accepted snapshots
 * and transport context, and distinguishes source formats at one boundary.
 */
const retainedPackageKey = (source: RetainedPackageSource): string => {
  switch (source.type) {
    case "registry":
      return JSON.stringify([
        source.type,
        source.url.href,
        source.owner,
        source.extensionType,
        source.name,
      ]);
    case "package":
      return JSON.stringify([
        source.type,
        source.ecosystem,
        source.key,
        source.identity,
        source.path,
        source.format,
      ]);
    case "git":
      return JSON.stringify([source.type, source.url.href, source.path, source.format]);
    case "path":
      return JSON.stringify([source.type, source.path, source.format]);
    case "http":
      return JSON.stringify([
        source.type,
        source.url.href,
        source.kind,
        source.entry ?? null,
        source.path,
        source.portable,
        source.format,
      ]);
  }
};

const retainedPackageSourceForRef = (
  ref: Exclude<ExtensionRef, { readonly refType: "workspace" }>,
): RetainedPackageSource => {
  if (ref.refType === "registry")
    return {
      type: "registry",
      url: ref.source.location,
      owner: ref.owner,
      extensionType: toExtensionTypePlural(ref.type),
      name: ref.name,
    };
  const format = ref.distribution?.format ?? "native";
  if (ref.refType === "package") return { ...ref.source, portable: ref.portable, format };
  if (ref.refType === "git-hosted")
    return {
      type: "git",
      url: ref.source.url,
      path: ref.distribution?.packageRoot ?? ref.sourcePath ?? ".",
      format,
    };
  if (ref.refType === "http")
    return {
      type: "http",
      url: ref.source.url,
      kind: ref.source.kind,
      ...(ref.source.entry === undefined ? {} : { entry: ref.source.entry }),
      path: ref.distribution?.packageRoot ?? ref.sourcePath,
      portable: ref.portable,
      format,
    };
  return {
    type: "path",
    path: localPackageRoot(ref.sourcePath ?? ref.source.path, ref.distribution?.componentPath),
    format,
  };
};

/** Identify the retained package backing an external reference independently of its consumer. */
export const retainedPackageKeyForRef = (
  ref: Exclude<ExtensionRef, { readonly refType: "workspace" }>,
): string => retainedPackageKey(retainedPackageSourceForRef(ref));

/** Every accepted component, including disabled and currently unreached bindings. */
export const retainedPackageBindings = (lockfile: Lockfile) =>
  installableExtensionTypes.flatMap((type) =>
    Object.entries(lockEntries[type].entries(lockfile)).map(([key, entry]) => ({
      type,
      key,
      entry,
      packageKey: retainedPackageKey(packageSourceForEntry(toExtensionTypePlural(type), entry)),
    })),
  );

/** Whether an accepted immutable snapshot matches the retained binding. */
export const retainedBindingMatchesRef = (
  entry: ReturnType<typeof retainedPackageBindings>[number]["entry"],
  ref: Extract<ExtensionRef, { readonly refType: "http" | "git-hosted" | "package" }>,
): boolean =>
  ref.refType === "git-hosted"
    ? "commit" in entry.resolved &&
      entry.resolved.commit === ref.gitCommitSha &&
      entry.resolved.tree === ref.gitTreeSha
    : JSON.stringify(entry.resolved) === JSON.stringify(ref.snapshot);

/** A restored ref can read the accepted component in place. A mutable upstream
 * path or a newly selected archive at another location is still an acquisition. */
export const selectsRetainedPackage = (
  path: Path.Path,
  ref: ExtensionRef,
  root: string,
  entry: LockEntry,
): boolean =>
  ref.refType !== "registry" &&
  ref.refType !== "workspace" &&
  path.resolve(fromFileLocation(ref.location)) ===
    path.resolve(root, ref.distribution?.componentPath ?? ".") &&
  retainedPackageKeyForRef(ref) ===
    retainedPackageKey(packageSourceForEntry(toExtensionTypePlural(ref.type), entry)) &&
  (ref.refType === "local" || retainedBindingMatchesRef(entry, ref));

export interface PackageAddressClaim {
  readonly packageKey: string;
  readonly address: string;
}

/**
 * Pair the package's relative install address with its retention key or report
 * SourceAddressInvalid.
 */
export const packageAddressClaimForRef = (
  ref: Exclude<ExtensionRef, { readonly refType: "workspace" }>,
): Result.Result<PackageAddressClaim, SourceAddressInvalid> =>
  Result.map(
    acquiredPackageRelativePath(ref, toExtensionTypePlural(ref.type), ref.name),
    (address) => ({ address, packageKey: retainedPackageKeyForRef(ref) }),
  );

/** Collect every accepted package's address claim, failing on the first invalid address. */
export const acceptedPackageAddressClaims = (
  lockfile: Lockfile,
): Result.Result<ReadonlyArray<PackageAddressClaim>, SourceAddressInvalid> => {
  const claims: PackageAddressClaim[] = [];
  for (const binding of retainedPackageBindings(lockfile)) {
    const address = acquiredPackageRelativePath(
      extensionPathSourceFromLockEntry(binding.entry),
      toExtensionTypePlural(binding.type),
      binding.entry.identity.name,
    );
    if (Result.isFailure(address)) return Result.fail(address.failure);
    claims.push({ packageKey: binding.packageKey, address: address.success });
  }
  return Result.succeed(claims);
};

const portableAddress = (address: string): Result.Result<string, SourceAddressInvalid> => {
  const segments: string[] = [];
  for (const [index, segment] of address.split("/").entries()) {
    const decoded =
      index === 0 && (segment === "_local" || segment === "_package")
        ? Result.succeed(segment)
        : decodeSourceSegment(segment);
    if (Result.isFailure(decoded)) return decoded;
    segments.push(decoded.success.normalize("NFC").toUpperCase().toLowerCase());
  }
  return Result.succeed(segments.join("/"));
};

/** Index complete path segments. Only overlapping boundaries need an ordered
 * search: the diagnostic names the earliest conflicting contributor. */
export const packageBoundaries = (
  separator: string,
  same: (left: PackageAddressClaim, right: PackageAddressClaim) => boolean,
) => {
  const roots = new Map<string, PackageAddressClaim>();
  const parents = new Set<string>();
  const add = (claim: PackageAddressClaim, path: string) => {
    const root = path.endsWith(separator) ? path : path + separator;
    const existing = roots.get(root);
    if (existing !== undefined && same(existing, claim)) return undefined;
    let overlap = existing !== undefined || parents.has(root);
    for (let i = root.indexOf(separator); i < root.length - 1; i = root.indexOf(separator, i + 1)) {
      const parent = root.slice(0, i + 1);
      if (roots.has(parent)) overlap = true;
      parents.add(parent);
    }
    if (overlap) {
      for (const [other, prior] of roots) {
        if ((root.startsWith(other) || other.startsWith(root)) && !same(prior, claim)) return prior;
      }
    }
    roots.set(root, claim);
    return undefined;
  };
  return { add, claims: () => [...roots.values()] };
};

/** Refuse aliases and overlapping payload boundaries before a candidate mutates content. */
export const validatePackageAddressClaims = (
  claims: ReadonlyArray<PackageAddressClaim>,
  root = "",
): Result.Result<ReadonlyArray<PackageAddressClaim>, SourceAddressInvalid> => {
  const boundaries = packageBoundaries(
    "/",
    (a, b) => a.packageKey === b.packageKey && a.address === b.address,
  );
  for (const claim of claims) {
    if (new TextEncoder().encode(`${root}/${claim.address}`).length > 4095)
      return Result.fail(
        new SourceAddressInvalid({
          detail:
            "Retained package path exceeds the filesystem limit; use a shorter workspace root or source address",
        }),
      );
    const folded = portableAddress(claim.address);
    if (Result.isFailure(folded)) return Result.fail(folded.failure);
    const prior = boundaries.add(claim, folded.success);
    if (prior !== undefined)
      return Result.fail(
        new SourceAddressInvalid({
          detail: `Retained package source addresses overlap: ${prior.packageKey} at ${prior.address} and ${claim.packageKey} at ${claim.address}; select distinct complete package boundaries`,
        }),
      );
  }
  return Result.succeed(boundaries.claims());
};
