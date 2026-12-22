import * as Option from "effect/Option";
import type { McpServerExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import {
  type McpServerLockEntry,
  type TreeIntegrity,
  gitSourceLockFields,
  pathSourceLockFields,
} from "@agentxm/workspace-kernel/workspace-state";

export const buildExternalMcpServerLockEntry = (args: {
  readonly ref: Exclude<McpServerExtensionRef, { readonly refType: "registry" | "workspace" }>;
  readonly treeIntegrity: TreeIntegrity;
  readonly localPath: Option.Option<string>;
}): McpServerLockEntry => {
  const { ref } = args;
  if (ref.refType === "package")
    return {
      source: { ...ref.source, path: ref.sourcePath, portable: false },
      identity: { name: ref.name, owner: ref.owner },
      resolved: ref.snapshot,
      treeIntegrity: args.treeIntegrity,
    };
  if (ref.refType === "http")
    return {
      source: { ...ref.source, path: ref.sourcePath, portable: false },
      identity: { name: ref.name, owner: ref.owner },
      resolved: ref.snapshot,
      treeIntegrity: args.treeIntegrity,
    };
  const { treeIntegrity } = args;
  if (ref.refType === "local") {
    const path = ref.sourcePath ?? Option.getOrElse(args.localPath, () => ref.source.path);
    return pathSourceLockFields({ path, name: ref.name, treeIntegrity, owner: ref.owner });
  }
  const selection = {
    source: ref.source,
    selectedPath: Option.fromUndefinedOr(ref.sourcePath).pipe(
      Option.filter((value) => value !== "" && value !== "."),
    ),
    commit: ref.gitCommitSha,
    tree: ref.gitTreeSha,
    name: ref.name,
    treeIntegrity,
  };
  return gitSourceLockFields({ ...selection, owner: ref.owner });
};
