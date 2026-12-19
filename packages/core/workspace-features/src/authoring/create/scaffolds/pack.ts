/**
 * The starter manifest a new pack is created with: an empty membership the
 * author fills with `axm packs add`.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { PackManifest } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { INITIAL_EXTENSION_VERSION } from "../../initial-version.js";

import { manifestText, stageFileAt, type AuthoredScaffold } from "./scaffold.js";
import {
  manifestFilenameForType,
  manifestSchemaUrlForType,
} from "@agentxm/extension-model/unstable/extensions/common";

export const packScaffold = (args: {
  readonly name: string;
  readonly owner: Handle;
  readonly description?: string | undefined;
}): AuthoredScaffold => {
  const manifest: PackManifest = {
    $schema: manifestSchemaUrlForType("pack"),
    owner: args.owner,
    type: "pack",
    name: decodeExtensionNameSync(args.name),
    version: INITIAL_EXTENSION_VERSION,
    ...(args.description === undefined ? {} : { description: args.description }),
    dependencies: {},
  };
  return {
    subject: "Pack",
    contentFiles: [manifestFilenameForType("pack")],
    entryFile: manifestFilenameForType("pack"),
    populate: (stagingPath) =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        yield* stageFileAt({
          path: path.join(stagingPath, manifestFilenameForType("pack")),
          contents: manifestText(manifest),
        });
      }),
  };
};
