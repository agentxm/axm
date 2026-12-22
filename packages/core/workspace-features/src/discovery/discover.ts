/** Read a single project. Only explicit Registry and Git recommendations or Community requests may leave it. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import {
  parseExtensionFqnParts,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/common";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import type { RegistryClientFactoryService } from "@agentxm/registry-client";
import {
  findLocalOrGitExtensionsFromSource,
  withSharedGitDiscoveryCheckouts,
} from "@agentxm/workspace-kernel/sources";
import { queryRegistries } from "./community.js";
import {
  compare,
  type DeclaredRecommendation,
  type Diagnostic,
  type DiscoverPackageResult,
  type DiscoverResultEntry,
} from "./discovery-model.js";
import { discoverEmbedded } from "./embedded.js";
import { observeDependencies } from "./observe-dependencies.js";

const otherRecommendation = Effect.fn("discover.localOrGit")(function* (
  projectDir: string,
  claim: DeclaredRecommendation,
) {
  const { source, type, ref } = claim;
  const parts = parseExtensionFqnParts(ref);
  if (!parts || source.type === "package" || source.type === "registry") return undefined;
  const path = yield* Path.Path;
  const common = {
    source,
    type,
    ref,
    attestedBy: ["package"] as const,
    official: false,
    embedded: false,
    recommended: true,
    declarationIndexes: claim.indexes,
    conflicts: [],
  };
  const unresolved = (reason: string): DiscoverResultEntry => ({
    ...common,
    reason,
    resolved: false,
    previews: [],
  });
  const target =
    source.type === "path"
      ? { type: "local" as const, path: path.resolve(projectDir, source.path) }
      : {
          type: "git" as const,
          url: source.url,
          ref: Option.fromUndefinedOr(source.revision),
          subPath: Option.fromUndefinedOr(source.path),
        };
  if (
    target.type === "git" &&
    (target.url.password ||
      target.url.search ||
      target.url.hash ||
      !["file:", "https:", "ssh:"].includes(target.url.protocol))
  )
    return unresolved("invalid-locator");
  const result = yield* Effect.result(
    findLocalOrGitExtensionsFromSource(target, {
      names: [parts.name],
      owner: Option.some(parts.owner),
      type: parts.type,
    }),
  );
  if (Result.isFailure(result)) return unresolved("source-unavailable");
  const [candidate] = result.success;
  if (result.success.length !== 1 || !candidate)
    return unresolved(result.success.length ? "ambiguous" : "not-found");
  const { owner, name } = candidate.identity;
  if (name !== parts.name || owner !== parts.owner) return unresolved("identity-mismatch");
  const identity = { owner, name, type };
  const extension =
    source.type === "git"
      ? { ...identity, resolution: source }
      : { ...identity, resolution: source };
  const locator = printSourceParams(
    source.type === "path" ? { type: "local", path: source.path } : target,
  );
  return {
    ...common,
    resolved: true,
    extension,
    previews: [
      ["axm", toExtensionTypePlural(type), "install", locator, `--${type}`, name, "--preview"],
    ],
  } satisfies DiscoverResultEntry;
});

const orderKey = (entry: DiscoverResultEntry) => {
  const source = entry.source;
  const address =
    source.type === "package" || source.type === "path"
      ? source.path
      : source.type === "git"
        ? [source.url.href, source.path ?? "", source.revision ?? ""].join("\0")
        : source.url.href;
  return [source.type, address, entry.type, entry.ref ?? ""].join("\0");
};

const withConflicts = (packages: DiscoverPackageResult[]) => {
  const names = new Map<string, number>();
  const key = (entry: DiscoverResultEntry) =>
    entry.nativeName === undefined
      ? undefined
      : `${entry.type}/${entry.nativeName.normalize("NFC").toLowerCase()}`;
  for (const pkg of packages)
    for (const row of pkg.extensions) {
      const name = key(row);
      if (name !== undefined) names.set(name, (names.get(name) ?? 0) + 1);
    }
  return packages.map((pkg) => {
    const byRef = new Map<string, number>();
    for (const row of pkg.extensions)
      if (row.source.type === "package" && row.ref !== undefined)
        byRef.set(row.ref, (byRef.get(row.ref) ?? 0) + 1);
    return {
      ...pkg,
      extensions: pkg.extensions.map((entry) => {
        const name = key(entry);
        const conflicts = [...entry.conflicts];
        if (name !== undefined && (names.get(name) ?? 0) > 1)
          conflicts.push("duplicate-native-name");
        if (
          entry.source.type === "package" &&
          entry.ref !== undefined &&
          (byRef.get(entry.ref) ?? 0) > 1
        )
          conflicts.push("multiple-directories");
        return { ...entry, conflicts };
      }),
    };
  });
};

export const discover = (
  projectDir: string,
  registryFactory: RegistryClientFactoryService,
  selectors: readonly string[] = [],
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const diagnostics: Diagnostic[] = [];
      const detected = yield* observeDependencies(projectDir, diagnostics);
      const registry = yield* queryRegistries(
        detected.packages,
        selectors,
        registryFactory,
        diagnostics,
      );
      const packages: DiscoverPackageResult[] = [];
      for (const pkg of detected.packages) {
        const extensions: DiscoverResultEntry[] = [
          ...(yield* discoverEmbedded(pkg, diagnostics)),
          ...(registry.results.get(pkg) ?? []),
        ];
        for (const claim of pkg.recommendations) {
          const entry = yield* otherRecommendation(projectDir, claim);
          if (entry !== undefined) extensions.push(entry);
        }
        extensions.sort((a, b) => compare(orderKey(a), orderKey(b)));
        if (extensions.length > 0)
          packages.push({ detectedPackage: pkg.purl, keys: pkg.keys, extensions });
      }
      return {
        packages: withConflicts(packages),
        totalDetected: detected.totalDetected,
        registryAvailable: registry.registryAvailable,
        diagnostics,
        coverage: {
          local: diagnostics.some(
            (d) =>
              ![
                "registry-unavailable",
                "unconfirmed-response",
                "conflicting-registry-claims",
              ].includes(d.reason),
          )
            ? ("incomplete" as const)
            : ("complete" as const),
          community: registry.community,
        },
      };
    }).pipe(withSharedGitDiscoveryCheckouts),
  ).pipe(Effect.annotateLogs({ command: "discover", projectDir }), Effect.withSpan("discover"));

export type DiscoverResult = Effect.Success<ReturnType<typeof discover>>;
