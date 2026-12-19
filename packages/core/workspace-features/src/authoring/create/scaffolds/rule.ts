/**
 * The starter content a new rule is created with.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  RULE_BODY_FILENAME,
  type RuleManifest,
} from "@agentxm/extension-model/unstable/rules/manifest-schema";
import { INITIAL_EXTENSION_VERSION } from "../../initial-version.js";

import { manifestText, stageFileAt, type AuthoredScaffold } from "./scaffold.js";
import {
  manifestFilenameForType,
  manifestSchemaUrlForType,
} from "@agentxm/extension-model/unstable/extensions/common";

/** Rule bodies live under `src/` alongside every other package-body type. */
const RULE_SOURCE_DIR = "src";
const RULE_BODY = `${RULE_SOURCE_DIR}/${RULE_BODY_FILENAME}`;
export const ruleScaffold = (args: {
  readonly name: string;
  readonly owner: Handle;
  readonly description?: string | undefined;
  readonly title: Option.Option<string>;
}): AuthoredScaffold => {
  const name = decodeExtensionNameSync(args.name);
  const title = Option.getOrElse(args.title, () => String(name));
  const manifest: RuleManifest = {
    $schema: manifestSchemaUrlForType("rule"),
    owner: args.owner,
    name,
    version: INITIAL_EXTENSION_VERSION,
    ...(args.description === undefined ? {} : { description: args.description }),
    type: "rule",
    title,
  };
  return {
    subject: "Rule",
    contentFiles: [manifestFilenameForType("rule"), RULE_BODY],
    entryFile: RULE_BODY,
    populate: (stagingPath) =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        yield* stageFileAt({
          path: path.join(stagingPath, manifestFilenameForType("rule")),
          contents: manifestText(manifest),
        });
        yield* stageFileAt({
          path: path.join(stagingPath, RULE_SOURCE_DIR, RULE_BODY_FILENAME),
          contents: `# ${title}\n\nDescribe the behavior this rule asks agents to follow.\n`,
        });
      }),
  };
};
