import type { BoundPackageSource } from "../../sources/types.js";
import type { PackageRefDetails } from "./ref-base.js";
import type { HttpSource } from "../../sources/types.js";
import type { HttpRefDetails } from "./ref-base.js";
import type { ExtensionName } from "../common.js";
import type {
  ExtensionRefBase,
  GitHostedRefDetails,
  LocalRefDetails,
  RegistryRefDetails,
  WorkspaceRefDetails,
} from "./ref-base.js";
import type {
  GitBasedSource,
  LocalSource,
  RegistrySource,
  WorkspaceSource,
} from "../../sources/types.js";

type KnowledgeExtensionRefBase<TRefType, TSource> = ExtensionRefBase<
  "knowledge",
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
  readonly knowledge: {
    readonly name: ExtensionName;
    /** What the package's manifest says it is for, where discovery read one. */
    readonly description?: string;
  };
};

export type GitHostedKnowledgeRef = KnowledgeExtensionRefBase<"git-hosted", GitBasedSource> &
  GitHostedRefDetails;
export type RegistryKnowledgeRef = KnowledgeExtensionRefBase<"registry", RegistrySource> &
  RegistryRefDetails;
export type LocalKnowledgeRef = KnowledgeExtensionRefBase<"local", LocalSource> & LocalRefDetails;
export type WorkspaceKnowledgeRef = KnowledgeExtensionRefBase<"workspace", WorkspaceSource> &
  WorkspaceRefDetails;
export type HttpKnowledgeRef = KnowledgeExtensionRefBase<"http", HttpSource> & HttpRefDetails;
export type PackageKnowledgeRef = KnowledgeExtensionRefBase<"package", BoundPackageSource> &
  PackageRefDetails;

export type KnowledgeExtensionRef =
  | PackageKnowledgeRef
  | HttpKnowledgeRef
  | GitHostedKnowledgeRef
  | RegistryKnowledgeRef
  | LocalKnowledgeRef
  | WorkspaceKnowledgeRef;
