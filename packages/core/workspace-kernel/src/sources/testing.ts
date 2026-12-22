/**
 * @agentxm/workspace-kernel/sources deterministic test ports.
 *
 * The four seams this integration declares but does not implement — the
 * workspace catalog it reads facts from, the official-skill gate, the
 * registry resolution policy, and the Git worktree comparison publication
 * preflight consults — plus an inert provider set for runs that must be shown
 * never to fetch a source, and a Git environment for tests that drive real
 * repositories. Each carries workspace facts as data, so a test
 * states the facts it depends on instead of building a workspace to imply
 * them. Production source never imports this module.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import {
  boundedPackageContent,
  packageFailure,
  type PackageContentAdapter,
  type PackageResources,
} from "./package-content.js";

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import type { RegistrySourceHost } from "@agentxm/extension-model/unstable/sources/types";
import {
  isExactVersionRequest,
  normalizeVersionRequest,
} from "@agentxm/extension-model/unstable/version-constraints";
import { admittedReleases } from "@agentxm/extension-model/unstable/version-constraints/version-selection";

import { AxmSkillCandidateGate, type AxmSkillCandidateGateService } from "./axm-skill-gate.js";
import { SourceNotResolvable } from "./errors.js";
import {
  GitDirectoryComparison,
  type GitDirectoryComparisonService,
} from "./git/directory-comparison.js";
import { RegistryResolutionPolicy, requiresAxmSkillProbe } from "./registry-resolution-policy.js";
import { SourceHostProviders, type SourceHostProvidersService } from "./service.js";
import {
  WorkspaceCatalog,
  type ConfiguredSourceHost,
  type DesiredExtensionGraphView,
} from "./workspace-catalog.js";

export interface WorkspaceCatalogTestOptions {
  readonly workspaceRoot?: string;
  readonly sources?: ReadonlyArray<ConfiguredSourceHost>;
  readonly registrySources?: ReadonlyArray<RegistrySourceHost>;
  readonly defaultRegistry?: string;
  readonly desiredExtensionGraph?: DesiredExtensionGraphView;
}

/**
 * The workspace facts source resolution reads, stated directly.
 *
 * `registrySources` defaults to the registry-typed entries of `sources`, so a
 * test that names its configured sources once does not restate them.
 */
export const WorkspaceCatalogTest = (
  options: WorkspaceCatalogTestOptions = {},
): Layer.Layer<WorkspaceCatalog> => {
  const sources = options.sources ?? [];
  const registrySources =
    options.registrySources ??
    sources.filter((source): source is RegistrySourceHost => source.type === "registry");
  return Layer.succeed(WorkspaceCatalog, {
    workspaceRoot: options.workspaceRoot ?? "/tmp/axm",
    configuredSources: Effect.succeed(sources),
    registrySourceHosts: Effect.succeed(registrySources),
    defaultRegistry: Effect.succeed(options.defaultRegistry ?? "agentxm"),
    desiredExtensionGraph: Effect.succeed(
      options.desiredExtensionGraph ?? { nodes: [], problems: [], packMembership: [] },
    ),
  });
};

/**
 * The official-skill gate. The default reports every candidate as not the
 * official AXM skill; a test exercising the gate supplies its own evaluation.
 */
export const AxmSkillCandidateGateTest = (
  evaluate?: AxmSkillCandidateGateService["evaluate"],
): Layer.Layer<AxmSkillCandidateGate> =>
  Layer.succeed(AxmSkillCandidateGate, {
    evaluate: evaluate ?? (() => Effect.succeed(null)),
  });

/**
 * The Registry's own selection rule with no release-age policy applied: every
 * matching version is a selectable candidate, newest first; nothing is
 * withheld and nothing is excepted. A test that needs the age gate composes
 * the real policy from `@agentxm/workspace-kernel/resolution` instead.
 */
export const RegistryResolutionPolicyTest: Layer.Layer<RegistryResolutionPolicy> = Layer.succeed(
  RegistryResolutionPolicy,
  {
    assess: (index, options) => {
      const candidates = admittedReleases(index.versions, options.versionRange).map(
        ({ version }) => ({
          version,
          outcome: { kind: "selected" as const },
        }),
      );
      const selected = candidates[0];
      const requested = normalizeVersionRequest(options.versionRange);
      return {
        decision:
          selected !== undefined
            ? { kind: "selected", version: selected.version }
            : isExactVersionRequest(requested)
              ? { kind: "not_found" }
              : { kind: "version_unsatisfied", requestedRange: requested },
        ...(requiresAxmSkillProbe(options) ? { probeCandidates: candidates } : {}),
      };
    },
  },
);

/**
 * The Git worktree comparison publication preflight consults. The default
 * reports no enclosing worktree, which is the honest answer for a fixture
 * directory outside any repository; pass `compare` to model a dirty or
 * diverged source.
 */
export const GitDirectoryComparisonTest = (
  compare: GitDirectoryComparisonService["compare"] = () => Effect.succeed(Option.none()),
): Layer.Layer<GitDirectoryComparison> => Layer.succeed(GitDirectoryComparison, { compare });

/**
 * A provider set that resolves nothing and fetches nothing, failing with the
 * integration's own typed refusal. Compose it when the run under test must be
 * shown to decide before it reaches a source; override one member to let a
 * single lookup through.
 */
export const SourceHostProvidersTest = (
  overrides: Partial<SourceHostProvidersService> = {},
): Layer.Layer<SourceHostProviders> =>
  Layer.succeed(SourceHostProviders, {
    find: () => Effect.succeed([]),
    resolveNamedRegistry: () =>
      Effect.fail(
        new SourceNotResolvable({
          category: "not_found",
          detail: "The test provider set resolves no named Registry.",
        }),
      ),
    fetch: () =>
      Effect.fail(
        new SourceNotResolvable({
          category: "not_found",
          detail: "The test provider set fetches no source.",
        }),
      ),
    acquireForTransition: () =>
      Effect.fail(
        new SourceNotResolvable({
          category: "not_found",
          detail: "The test provider set acquires no source.",
        }),
      ),
    cloneUrl: () => Option.none(),
    origin: (source) => source.type,
    ...overrides,
  });

/** An adapter over owned byte records. There are no host paths or filesystem operations here. */
export const memoryPackageAdapter = (input: {
  readonly type: "npm" | "generic";
  readonly key: string;
  readonly name: string;
  readonly version: string;
  readonly files: Readonly<Record<string, string | Uint8Array>>;
  readonly agentExtensions?: unknown;
  readonly metadataOnly?: boolean;
  readonly resources?: (base: PackageResources) => PackageResources;
}) => {
  const stats = { opened: 0, closed: 0, reads: Array<string>(), listings: Array<string>() };
  const type = Schema.decodeUnknownSync(PackageTypeSchema)(input.type);
  const files = new Map(
    Object.entries(input.files).map(([name, value]) => [
      name,
      typeof value === "string" ? new TextEncoder().encode(value) : value,
    ]),
  );
  const directories = new Map<string, Set<string>>([[".", new Set()]]);
  for (const key of files.keys()) {
    let parent = ".";
    const segments = key.split("/");
    for (const [index, segment] of segments.entries()) {
      const entries = directories.get(parent) ?? new Set<string>();
      entries.add(segment);
      directories.set(parent, entries);
      if (index < segments.length - 1) parent = parent === "." ? segment : `${parent}/${segment}`;
    }
  }
  const open = Effect.acquireRelease(
    Effect.sync(() => {
      stats.opened++;
      const base: PackageResources = {
        inspect: (path) =>
          Effect.sync(() => {
            const record = files.get(path);
            if (record) return { kind: "file" as const, mode: 0o644, size: record.byteLength };
            if (directories.has(path)) return { kind: "directory" as const };
            return undefined;
          }),
        list: (path) => {
          stats.listings.push(path);
          return Stream.fromIterable([...(directories.get(path) ?? [])].sort().reverse());
        },
        read: (path) => {
          stats.reads.push(path);
          const bytes = files.get(path);
          return bytes === undefined
            ? Stream.fail(packageFailure(path, "missing", "Missing resource"))
            : Stream.succeed(bytes);
        },
      };
      return boundedPackageContent(input.resources?.(base) ?? base);
    }),
    () =>
      Effect.sync(() => {
        stats.closed++;
      }),
  );
  const adapter: PackageContentAdapter = {
    type,
    acceptsKey: (key) => key === input.key,
    detect: (_project, key) =>
      Effect.sync(() =>
        key !== undefined && key !== input.key
          ? []
          : [
              {
                type,
                source: "memory",
                declaration: { name: input.key, specifier: input.version },
                purl: { type, name: input.name, version: input.version },
                resolution: {
                  state: "resolved" as const,
                  metadata: { agentExtensions: input.agentExtensions },
                  fallbackName: input.name,
                  instance: input.key,
                  ...(input.metadataOnly ? {} : { open }),
                },
              },
            ],
      ),
  };
  return { adapter, stats };
};
