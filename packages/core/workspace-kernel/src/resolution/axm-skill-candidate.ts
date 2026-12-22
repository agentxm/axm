import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import type { WalkedFileText } from "../workspace-state/index.js";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import {
  AxmSkillCompatibilityPolicy,
  AxmSkillCompatibilityUnavailable,
} from "@agentxm/cli-maintenance/official-skill/application";
import {
  AxmSkillIncompatible,
  evaluateAxmSkillCompatibility,
  type AxmSkillCompatibility,
  type AxmSkillCompatibilityCandidate,
} from "@agentxm/cli-maintenance/official-skill/domain";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { readManifestJsonSyntax, readSkillMd } from "@agentxm/extension-content";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";

const parseManifest = (content: Option.Option<string>, source: string) =>
  Effect.gen(function* () {
    const value = Option.isSome(content)
      ? Option.getOrUndefined(
          yield* readManifestJsonSyntax(content.value, source).pipe(Effect.option),
        )
      : undefined;
    if (!Predicate.isReadonlyObject(value)) return { official: false, version: null };
    return {
      official:
        value["owner"] === OFFICIAL_AXM_SKILL.owner &&
        value["type"] === OFFICIAL_AXM_SKILL.type &&
        value["name"] === OFFICIAL_AXM_SKILL.name,
      version: typeof value["version"] === "string" ? value["version"] : null,
    };
  });

const isKnownOfficialRef = (ref: SkillExtensionRef): boolean =>
  (ref.refType === "registry" || ref.refType === "workspace") &&
  ref.owner === OFFICIAL_AXM_SKILL.owner &&
  ref.name === OFFICIAL_AXM_SKILL.name;

const sourceForRef = (ref: SkillExtensionRef): string => {
  switch (ref.refType) {
    case "registry":
      return `${ref.owner}/skills/${ref.name}@${ref.version}`;
    case "workspace":
      return `workspace:${ref.owner}/skills/${ref.name}`;
    case "package":
    case "http":
    case "git-hosted":
    case "local":
      return ref.location;
  }
};

export interface ValidateAxmSkillCandidateArgs {
  readonly ref: SkillExtensionRef;
  readonly packageRoot: string;
  readonly skillSourcePath: string;
  readonly observedText?: WalkedFileText;
}

/** The manifest determines whether compatibility needs the candidate's body. */
const readAxmSkillCandidate = (args: ValidateAxmSkillCandidateArgs) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const skillMdPath = path.join(args.skillSourcePath, "SKILL.md");
    const readText = (file: string) => {
      const text = args.observedText?.text(file);
      return text !== undefined && Option.isSome(text)
        ? Effect.succeed(text.value)
        : fs.readFileString(file);
    };
    const manifestPath = path.join(args.packageRoot, manifestFilenameForType("skill"));
    const manifest = yield* readText(manifestPath).pipe(
      Effect.option,
      Effect.flatMap((content) => parseManifest(content, manifestPath)),
    );
    return {
      official: isKnownOfficialRef(args.ref) || manifest.official,
      version: manifest.version,
      skillMd: Effect.suspend(() => readText(skillMdPath)).pipe(
        Effect.result,
        Effect.map((outcome) => ({ path: skillMdPath, outcome })),
      ),
    };
  });

const evaluateOfficialSkill = (
  ref: SkillExtensionRef,
  version: string | null,
  skillMd: { readonly path: string; readonly outcome: Result.Result<string, PlatformError> },
): Effect.Effect<AxmSkillCompatibility, AxmSkillCompatibilityUnavailable> =>
  Effect.gen(function* () {
    const skillContent = Result.getSuccess(skillMd.outcome);
    const parsedSkill = Option.isSome(skillContent)
      ? yield* readSkillMd(skillContent.value, "axm", skillMd.path)
      : Option.none();
    const candidate = {
      manifestVersion: version,
      metadata: Option.match(parsedSkill, {
        onNone: () => null,
        onSome: (skill) => Option.getOrNull(skill.metadata),
      }),
      source: sourceForRef(ref),
      authority: ref.refType === "registry" || ref.refType === "workspace" ? ref.refType : null,
    } satisfies AxmSkillCompatibilityCandidate;
    const policy = yield* Effect.serviceOption(AxmSkillCompatibilityPolicy);
    const result = Option.match(policy, {
      onNone: () => evaluateAxmSkillCompatibility({ cliVersion: null, skill: candidate }),
      onSome: (service) => service.evaluate({ fqn: OFFICIAL_AXM_SKILL.fqn, candidate }),
    });
    if (result === null) {
      return yield* new AxmSkillCompatibilityUnavailable();
    }
    return result;
  });

/** Inspect candidate bytes and evaluate official AXM skill compatibility. */
export const evaluateAxmSkillCandidate = (
  args: ValidateAxmSkillCandidateArgs,
): Effect.Effect<
  AxmSkillCompatibility | null,
  AxmSkillCompatibilityUnavailable,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const candidate = yield* readAxmSkillCandidate(args);
    if (!candidate.official) return null;
    return yield* evaluateOfficialSkill(args.ref, candidate.version, yield* candidate.skillMd);
  });

const refuseIncompatible = (
  result: AxmSkillCompatibility | null,
): Effect.Effect<AxmSkillCompatibility | null, AxmSkillIncompatible> =>
  result !== null && result.status === "incompatible"
    ? Effect.fail(new AxmSkillIncompatible({ compatibility: result }))
    : Effect.succeed(result);

/** Validate official AXM skill bytes before any workspace state is changed. */
export const validateAxmSkillCandidate = (
  args: ValidateAxmSkillCandidateArgs,
): Effect.Effect<
  AxmSkillCompatibility | null,
  AxmSkillCompatibilityUnavailable | AxmSkillIncompatible,
  FileSystem.FileSystem | Path.Path
> => evaluateAxmSkillCandidate(args).pipe(Effect.flatMap(refuseIncompatible));

/**
 * Validate as `validateAxmSkillCandidate` does, and return the outcome of the
 * one SKILL.md read the check made, with the path it read, so the caller can
 * derive the skill's native name from the same bytes before anything is
 * written. The outcome is the read's own content or failure.
 */
export const validateAxmSkillCandidateReadingSkillMd = (args: ValidateAxmSkillCandidateArgs) =>
  Effect.gen(function* () {
    const candidate = yield* readAxmSkillCandidate(args);
    const skillMd = yield* candidate.skillMd;
    const compatibility = candidate.official
      ? yield* evaluateOfficialSkill(args.ref, candidate.version, skillMd).pipe(
          Effect.flatMap(refuseIncompatible),
        )
      : null;
    return { compatibility, skillMd };
  });
