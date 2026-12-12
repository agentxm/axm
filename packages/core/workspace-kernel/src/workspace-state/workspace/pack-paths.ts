/** Packs use the shared authored or source-address package placement. */
import type { AbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import { computeExtensionPathsForLayout, type ExtensionPathSource } from "./extension-paths.js";
import type { WorkspaceLayout } from "./layout.js";

export interface PackDirPath {
  readonly canonicalPath: AbsolutePath;
}

/**
 * Locate a Pack in its workspace layout. The acquired package address must be valid or path
 * construction throws.
 */
export const computePackPathsForLayout = (
  join: (...paths: string[]) => string,
  layout: WorkspaceLayout,
  source: ExtensionPathSource,
  name: string,
): PackDirPath => computeExtensionPathsForLayout(join, layout, source, "packs", name);
