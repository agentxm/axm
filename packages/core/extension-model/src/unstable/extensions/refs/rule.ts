import type { BoundPackageSource } from "../../sources/types.js";
import type { PackageRefDetails } from "./ref-base.js";
import type { HttpSource } from "../../sources/types.js";
import type { HttpRefDetails } from "./ref-base.js";
/**
 * Concrete rule ref types.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type {
  GitHostedRefDetails,
  LocalRefDetails,
  RegistryRefDetails,
  WorkspaceRefDetails,
} from "./ref-base.js";
import type { ExtensionRefBase } from "./ref-base.js";
import type {
  GitBasedSource,
  LocalSource,
  RegistrySource,
  WorkspaceSource,
} from "../../sources/types.js";
import type { ExtensionName } from "../common.js";

type RuleExtensionRefBase<TRefType, TSource> = ExtensionRefBase<
  "rule",
  Extract<TRefType, "git-hosted" | "registry" | "local" | "workspace" | "http" | "package">,
  Extract<
    TSource,
    | GitBasedSource
    | RegistrySource
    | LocalSource
    | WorkspaceSource
    | HttpSource
    | BoundPackageSource
  >
> & {
  readonly rule: {
    readonly name: ExtensionName;
    /** What the package's manifest says it is for, where discovery read one. */
    readonly description?: string;
  };
};

/** @experimental */
export type GitHostedRuleRef = RuleExtensionRefBase<"git-hosted", GitBasedSource> &
  GitHostedRefDetails;
/** @experimental */
export type RegistryRuleRef = RuleExtensionRefBase<"registry", RegistrySource> & RegistryRefDetails;
/** @experimental */
export type LocalRuleRef = RuleExtensionRefBase<"local", LocalSource> & LocalRefDetails;
/** @experimental */
export type WorkspaceRuleRef = RuleExtensionRefBase<"workspace", WorkspaceSource> &
  WorkspaceRefDetails;

/** @experimental */
export type HttpRuleRef = RuleExtensionRefBase<"http", HttpSource> & HttpRefDetails;
export type PackageRuleRef = RuleExtensionRefBase<"package", BoundPackageSource> &
  PackageRefDetails;

export type RuleExtensionRef =
  | PackageRuleRef
  | HttpRuleRef
  | GitHostedRuleRef
  | RegistryRuleRef
  | LocalRuleRef
  | WorkspaceRuleRef;
