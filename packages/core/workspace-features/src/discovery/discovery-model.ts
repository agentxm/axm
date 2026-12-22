import * as Schema from "effect/Schema";
import type { DiscoveryResolvedExtension } from "@agentxm/registry-client";
import {
  PackageUrlSchema,
  type PackageUrlParts,
} from "@agentxm/extension-model/unstable/packaging/package-url";
import type {
  AgentExtensionRecommendation,
  AgentExtensionSource,
} from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import type { PackageObservation } from "@agentxm/workspace-kernel/sources";

export interface DiscoverResultEntry {
  readonly ref?: string;
  readonly type: ExtensionType;
  readonly nativeName?: string;
  readonly source: AgentExtensionSource;
  readonly resolved: boolean;
  readonly reason?: string;
  readonly extension?: DiscoveryResolvedExtension | undefined;
  readonly attestedBy: ReadonlyArray<"package" | "extension">;
  readonly embedded: boolean | null;
  readonly recommended: boolean;
  readonly official: boolean | null;
  readonly packageVersionInRange?: boolean;
  readonly declarationIndexes: ReadonlyArray<number>;
  readonly conflicts: ReadonlyArray<string>;
  readonly previews: ReadonlyArray<ReadonlyArray<string>>;
}

export interface DiscoverPackageResult {
  readonly detectedPackage: PackageUrlParts;
  readonly keys: ReadonlyArray<string>;
  readonly extensions: ReadonlyArray<DiscoverResultEntry>;
}

export interface Diagnostic {
  readonly ecosystem: string;
  readonly keys: readonly string[];
  readonly path?: string;
  readonly index?: number;
  readonly reason: string;
  readonly recovery: string;
}

export interface DeclaredRecommendation {
  readonly declaration: AgentExtensionRecommendation;
  readonly ref: string;
  readonly type: ExtensionType;
  readonly source: AgentExtensionSource;
  readonly indexes: readonly number[];
}

export interface Dependency {
  readonly purl: PackageUrlParts;
  readonly keys: readonly string[];
  readonly content?: Extract<PackageObservation["resolution"], { state: "resolved" }>;
  readonly recommendations: ReadonlyArray<DeclaredRecommendation>;
}

export const encodePurl = Schema.encodeSync(PackageUrlSchema);

export const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const diagnostic = (
  pkg: Dependency,
  reason: string,
  recovery: string,
  path?: string,
): Diagnostic => ({
  ecosystem: pkg.purl.type,
  keys: pkg.keys,
  reason,
  recovery,
  ...(path === undefined ? {} : { path }),
});
