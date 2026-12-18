/** Git selector movement policy for resolution and metadata inspection. */

import * as Semver from "semver";

import * as Schema from "effect/Schema";
import { GitObjectIdSchema } from "@agentxm/extension-model/unstable/sources/types";
import type { GitRemoteRefs } from "../shared-acquisitions.js";

type GitSelectorAssessment =
  | { readonly kind: "branch"; readonly commit: string }
  | { readonly kind: "tag"; readonly newerTag?: string }
  | { readonly kind: "commit" }
  | { readonly kind: "unknown" };

const newerSemanticTag = (selector: string, tags: ReadonlyArray<string>): string | undefined => {
  const selected = Semver.parse(selector.replace(/^v/u, ""));
  if (selected === null) return undefined;
  return tags
    .flatMap((tag) => {
      const version = Semver.parse(tag.replace(/^v/u, ""));
      return version === null || Semver.lte(version, selected) ? [] : [{ tag, version }];
    })
    .sort((left, right) => Semver.rcompare(left.version, right.version))
    .at(0)?.tag;
};

/** Branches advance; advertised tags and commit selectors remain pinned. */
export const assessGitSelector = (
  selector: string | undefined,
  remote: GitRemoteRefs,
): GitSelectorAssessment => {
  if (selector === undefined)
    return remote.head === undefined
      ? { kind: "unknown" }
      : { kind: "branch", commit: remote.head };
  if (remote.tags.includes(selector)) {
    const newerTag = newerSemanticTag(selector, remote.tags);
    return { kind: "tag", ...(newerTag === undefined ? {} : { newerTag }) };
  }
  const commit = Object.hasOwn(remote.branches, selector) ? remote.branches[selector] : undefined;
  if (commit !== undefined) return { kind: "branch", commit };
  return Schema.is(GitObjectIdSchema)(selector) ? { kind: "commit" } : { kind: "unknown" };
};
