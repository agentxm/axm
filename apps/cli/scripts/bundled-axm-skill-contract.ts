import * as Effect from "effect/Effect";
import * as Base64 from "effect/encoding/Base64";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import * as Result from "effect/Result";
import { GenerationFailed } from "./generation.js";
import { stripRegionMarkers } from "./type-enumerations.js";
import * as Option from "effect/Option";

import { parseSkillMd } from "@agentxm/extension-content";
import { evaluateAxmSkillCompatibility } from "@agentxm/cli-maintenance/official-skill/domain";
import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";

export interface BundledAxmSkillContract {
  readonly version: string;
  readonly cliVersion: string;
  readonly cliVersionRange: string;
}

export const validateBundledAxmSkillContract = (
  manifestVersion: string,
  skillMd: string,
): Result.Result<BundledAxmSkillContract, GenerationFailed> => {
  const parsedSkill = parseSkillMd(skillMd, OFFICIAL_AXM_SKILL.name);
  if (Option.isNone(parsedSkill))
    return Result.fail(new GenerationFailed({ message: "invalid bundled AXM SKILL.md" }));

  const compatibility = evaluateAxmSkillCompatibility({
    cliVersion: manifestVersion,
    skill: {
      manifestVersion,
      metadata: Option.getOrNull(parsedSkill.value.metadata),
      source: `bundled:${OFFICIAL_AXM_SKILL.fqn}@${manifestVersion}`,
      authority: "bundled",
    },
  });
  if (
    compatibility.status !== "compatible" ||
    compatibility.declaredCliVersion === null ||
    compatibility.declaredCliVersionRange === null
  ) {
    return Result.fail(
      new GenerationFailed({
        message: `incompatible bundled AXM skill: ${compatibility.reasonCode ?? "unknown"}: ${compatibility.detail ?? "no detail"}`,
      }),
    );
  }

  return Result.succeed({
    version: manifestVersion,
    cliVersion: compatibility.declaredCliVersion,
    cliVersionRange: compatibility.declaredCliVersionRange,
  });
};

/** Preserve every supporting file byte for the materializer. Only SKILL.md is text. */
export const readBundledSkillSource = Effect.fnUntraced(function* (root: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const sourceFiles: Array<{ readonly path: string; readonly base64: string }> = [];
  let skillMd: string | undefined;
  const visit = (
    dir: string,
    prefix: string,
  ): Effect.Effect<void, PlatformError | GenerationFailed> =>
    Effect.gen(function* () {
      const entries = yield* fs.readDirectoryEntries(dir);
      for (const entry of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
        const file = path.join(dir, entry.name);
        const relative = prefix + entry.name;
        if (entry.type === "Directory") {
          yield* visit(file, relative + "/");
          continue;
        }
        if (entry.type !== "File")
          return yield* new GenerationFailed({
            message: `unsupported bundled skill entry: ${relative}`,
          });
        const bytes = yield* fs.readFile(file);
        if (relative === "SKILL.md") {
          const text = yield* Effect.try({
            try: () => new TextDecoder("utf-8", { fatal: true }).decode(bytes),
            catch: (cause) =>
              new GenerationFailed({ message: "invalid bundled SKILL.md encoding", cause }),
          });
          skillMd = stripRegionMarkers(text);
          sourceFiles.push({ path: relative, base64: Base64.encode(skillMd) });
        } else {
          sourceFiles.push({ path: relative, base64: Base64.encode(bytes) });
        }
      }
    });
  yield* visit(root, "");
  if (skillMd === undefined)
    return yield* new GenerationFailed({ message: "missing bundled SKILL.md" });
  return { skillMd, sourceFiles };
});
