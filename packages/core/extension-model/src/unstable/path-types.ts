/**
 * Nominal path string types.
 *
 * Use these at module boundaries after a path has been normalized by the
 * Effect `Path` service. Keep raw strings at external input boundaries.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Option from "effect/Option";
import type * as Path from "effect/Path";
import * as Schema from "effect/Schema";

const looksAbsolutePath = (value: string): boolean =>
  value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\");

const looksEscapingRelativePath = (value: string): boolean =>
  value === "" || value === ".." || value.startsWith("../") || value.startsWith("..\\");

export const AbsolutePathSchema = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((value: string) =>
      looksAbsolutePath(value) ? undefined : "Expected an absolute path",
    ),
  ),
  Schema.brand("AbsolutePath"),
);
export type AbsolutePath = Schema.Schema.Type<typeof AbsolutePathSchema>;

export const RelativePathSchema = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((value: string) =>
      looksAbsolutePath(value) || looksEscapingRelativePath(value)
        ? "Expected a relative path that stays within its root"
        : undefined,
    ),
  ),
  Schema.brand("RelativePath"),
);
export type RelativePath = Schema.Schema.Type<typeof RelativePathSchema>;

const decodeAbsolutePath = Schema.decodeUnknownSync(AbsolutePathSchema);
const decodeRelativePath = Schema.decodeUnknownSync(RelativePathSchema);

/**
 * Brand an already normalized absolute path. Throws when the path lacks an absolute prefix.
 *
 * @example
 * ```ts
 * import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
 * decodeAbsolutePathSync("/workspace");
 * ```
 */
export const decodeAbsolutePathSync = (value: string): AbsolutePath => decodeAbsolutePath(value);

/**
 * Brand an already normalized relative path. Throws for an empty path, an absolute prefix or
 * a leading parent segment. This does not normalize embedded parent segments.
 *
 * @example
 * ```ts
 * import { decodeRelativePathSync } from "@agentxm/extension-model/unstable/path-types";
 * decodeRelativePathSync("skills/review");
 * ```
 */
export const decodeRelativePathSync = (value: string): RelativePath => decodeRelativePath(value);

/**
 * Resolve an input using the supplied platform path service. Throws if the result does not
 * have an absolute path prefix.
 *
 * @example
 * ```ts
 * import type * as Path from "effect/Path";
 * import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
 * declare const path: Path.Path;
 * makeAbsolutePath(path, "./review");
 * ```
 */
export const makeAbsolutePath = (path: Path.Path, value: string): AbsolutePath =>
  decodeAbsolutePath(path.resolve(value));

/**
 * Normalize a native path. Absolute paths and paths escaping the root return None. A foreign
 * absolute prefix that the native service treats as relative can fail schema validation and
 * throw.
 *
 * @example
 * ```ts
 * import type * as Path from "effect/Path";
 * import { makeRelativePath } from "@agentxm/extension-model/unstable/path-types";
 * declare const path: Path.Path;
 * makeRelativePath(path, "skills/./review");
 * ```
 */
export const makeRelativePath = (path: Path.Path, value: string): Option.Option<RelativePath> => {
  if (path.isAbsolute(value)) return Option.none();
  const normalized = path.normalize(value);
  if (looksEscapingRelativePath(normalized)) return Option.none();
  return Option.some(decodeRelativePath(normalized));
};

const relativeToWorkspace = (path: Path.Path, workspaceRoot: string, target: string): string => {
  const root = path.resolve(workspaceRoot);
  const resolvedTarget = path.isAbsolute(target)
    ? path.resolve(target)
    : path.resolve(root, target);
  return path.relative(root, resolvedTarget);
};

/**
 * Resolve a native path relative to the workspace, returning None for targets outside it. Use
 * paths in the supplied service’s syntax to avoid foreign-prefix validation errors.
 *
 * @example
 * ```ts
 * import type * as Path from "effect/Path";
 * import { makeWorkspaceRelativePath } from "@agentxm/extension-model/unstable/path-types";
 * declare const path: Path.Path;
 * makeWorkspaceRelativePath(path, "/workspace", "/workspace/skills/review");
 * ```
 */
export const makeWorkspaceRelativePath = (
  path: Path.Path,
  workspaceRoot: string,
  target: string,
): Option.Option<RelativePath> => {
  const relative = relativeToWorkspace(path, workspaceRoot, target);
  return makeRelativePath(path, relative);
};

/**
 * Relativize a local source, retaining parent segments for sources outside the workspace.
 * Return None when the platform cannot represent a relative path across roots.
 *
 * @example
 * ```ts
 * import type * as Path from "effect/Path";
 * import { makeWorkspaceRelativeSourcePath } from "@agentxm/extension-model/unstable/path-types";
 * declare const path: Path.Path;
 * makeWorkspaceRelativeSourcePath(path, "/workspace", "../shared");
 * ```
 */
export const makeWorkspaceRelativeSourcePath = (
  path: Path.Path,
  workspaceRoot: string,
  target: string,
): Option.Option<string> => {
  const relative = relativeToWorkspace(path, workspaceRoot, target);
  if (path.isAbsolute(relative)) return Option.none();
  return Option.some(path.normalize(relative.length === 0 ? "." : relative));
};

/**
 * Check the resolved base or a descendant by directory boundary, rejecting siblings that
 * share a name prefix. This lexical check does not inspect filesystem links.
 *
 * @example
 * ```ts
 * import type * as Path from "effect/Path";
 * import { isPathSafe } from "@agentxm/extension-model/unstable/path-types";
 * declare const path: Path.Path;
 * isPathSafe(path, "/workspace", "/workspace/skills");
 * ```
 */
export const isPathSafe = (path: Path.Path, base: string, target: string): boolean => {
  const resolvedBase = path.resolve(base);
  const resolvedTarget = path.resolve(target);
  return resolvedTarget === resolvedBase || resolvedTarget.startsWith(resolvedBase + path.sep);
};
