/**
 * Lock entry field helpers.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Option from "effect/Option";
import type { TreeIntegrity } from "../../workspace/materialized-tree.js";
import type { ExtensionName } from "@agentxm/extension-model/unstable/extensions/common";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import type {
  GitBasedSource,
  RegistrySource,
} from "@agentxm/extension-model/unstable/sources/types";
import type { Version } from "@agentxm/extension-model/unstable/version-constraints";

const optionalField = <K extends string, V>(key: K, value: Option.Option<V>): { [P in K]?: V } => {
  const fields: { [P in K]?: V } = {};
  if (Option.isSome(value)) {
    fields[key] = value.value;
  }
  return fields;
};

interface GitLockInput {
  readonly source: GitBasedSource;
  readonly selectedPath: Option.Option<string>;
  readonly commit: string;
  readonly tree: string;
  readonly name: ExtensionName;
  readonly treeIntegrity: TreeIntegrity;
}

/**
 * Record a portable Git resolution without an owner. Pass the verified commit and
 * Git tree separately from the materialized package digest. A selected path takes
 * precedence over the source subpath, with no path recorded for the repository root.
 */
export const portableGitSourceLockFields = (input: GitLockInput) => {
  const path = Option.orElse(input.selectedPath, () => input.source.subPath).pipe(
    Option.filter((value) => value !== "" && value !== "."),
  );
  return {
    source: {
      type: "git" as const,
      url: input.source.url,
      ...optionalField("path", path),
      ...optionalField("revision", input.source.ref),
    },
    identity: { name: input.name },
    resolved: { commit: input.commit, tree: input.tree },
    treeIntegrity: input.treeIntegrity,
  };
};

/** Record a Git resolution whose manifest declares a package owner. */
export const gitSourceLockFields = (input: GitLockInput & { readonly owner: Handle }) => ({
  ...portableGitSourceLockFields(input),
  identity: { name: input.name, owner: input.owner },
});

/** Record a local source path, using the verified package digest as its resolved tree. */
export const pathSourceLockFields = (input: {
  readonly path: string;
  readonly name: ExtensionName;
  readonly treeIntegrity: TreeIntegrity;
  readonly owner: Handle;
}) => ({
  source: { type: "path" as const, path: input.path },
  identity: { owner: input.owner, name: input.name },
  resolved: { tree: input.treeIntegrity },
  treeIntegrity: input.treeIntegrity,
});

/** Record an exact Registry release, keeping the archive integrity separate from the extracted tree digest. */
export const registrySourceLockFields = (input: {
  readonly source: RegistrySource;
  readonly owner: Handle;
  readonly name: ExtensionName;
  readonly version: Version;
  readonly integrity: string;
  readonly publisherBindingId: string;
  readonly treeIntegrity: TreeIntegrity;
}) => ({
  source: { type: "registry" as const, url: input.source.location },
  identity: { owner: input.owner, name: input.name },
  resolved: {
    version: input.version,
    integrity: input.integrity,
    publisherBindingId: input.publisherBindingId,
  },
  treeIntegrity: input.treeIntegrity,
});
