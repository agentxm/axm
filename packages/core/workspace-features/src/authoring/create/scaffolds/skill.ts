/**
 * The starter content a new skill is created with.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { SkillManifest } from "@agentxm/extension-model/unstable/skills/manifest-schema";
import { INITIAL_EXTENSION_VERSION } from "../../initial-version.js";

import { manifestText, stageFileAt, type AuthoredScaffold } from "./scaffold.js";
import {
  manifestFilenameForType,
  manifestSchemaUrlForType,
} from "@agentxm/extension-model/unstable/extensions/common";

const SKILL_BODY = "src/SKILL.md";
const skillBody = (name: string, description: string | undefined) => `---
name: ${name}
description: ${description === undefined ? "Describe when this skill should be triggered by the agent" : JSON.stringify(description)}
---

Describe what this skill does and when to use it.
`;

export const skillScaffold = (args: {
  readonly name: string;
  readonly owner: Handle;
  readonly description?: string | undefined;
}): AuthoredScaffold => {
  const manifest: SkillManifest = {
    $schema: manifestSchemaUrlForType("skill"),
    owner: args.owner,
    type: "skill",
    name: decodeExtensionNameSync(args.name),
    version: INITIAL_EXTENSION_VERSION,
    ...(args.description === undefined ? {} : { description: args.description }),
  };
  return {
    subject: "Skill",
    contentFiles: [manifestFilenameForType("skill"), SKILL_BODY],
    entryFile: SKILL_BODY,
    populate: (stagingPath) =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        yield* stageFileAt({
          path: path.join(stagingPath, manifestFilenameForType("skill")),
          contents: manifestText(manifest),
        });
        yield* stageFileAt({
          path: path.join(stagingPath, ...SKILL_BODY.split("/")),
          contents: skillBody(args.name, args.description),
        });
      }),
  };
};
