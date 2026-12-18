import * as Option from "effect/Option";
import type {
  GitHostedSkillRef,
  SkillExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/skill";

const gitHostedSourceOrigin = (ref: GitHostedSkillRef): string => {
  return ref.source.url.href;
};

/**
 * Describe the recorded Git tree and directory for a Git-hosted skill. Other sources yield
 * undefined.
 */
export const gitHostedSkillArtifactSource = (ref: SkillExtensionRef) => {
  if (ref.refType !== "git-hosted") return undefined;

  const gitTreeHash = ref.gitTreeSha;
  const gitRef = Option.getOrUndefined(ref.source.ref);
  const directory =
    ref.sourcePath === undefined || ref.sourcePath.length === 0 ? "." : ref.sourcePath;

  return {
    type: ref.source.type,
    origin: gitHostedSourceOrigin(ref),
    ...(gitRef !== undefined ? { ref: gitRef } : {}),
    directory,
    gitTreeHash,
  };
};

/** A Git commit as a reader names it, where a release would show its version. */
export const shortRevision = (commit: string): string => commit.slice(0, 7);

/**
 * What a skill row names as the version it reaches: the release a registry
 * selected, or the commit a Git source resolved to.
 */
export const skillVersion = (ref: SkillExtensionRef): string | undefined =>
  ref.refType === "registry"
    ? ref.version
    : ref.refType === "git-hosted"
      ? shortRevision(ref.gitCommitSha)
      : undefined;
