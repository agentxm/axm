/**
 * The starter manifest a new MCP extension is created with.
 *
 * Leave the distribution unspecified until the author chooses a real
 * package or endpoint. A workspace name is never a launch instruction.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  MCP_SERVER_EXAMPLE_NAMESPACE,
  MCP_SERVER_REGISTRY_SERVER_SCHEMA_URL,
  type McpServerManifest,
} from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import { INITIAL_EXTENSION_VERSION } from "../../initial-version.js";

import { manifestText, stageFileAt, type AuthoredScaffold } from "./scaffold.js";
import {
  manifestFilenameForType,
  manifestSchemaUrlForType,
} from "@agentxm/extension-model/unstable/extensions/common";

export const mcpServerScaffold = (args: {
  readonly name: string;
  readonly owner: Handle;
  readonly description: string;
}): AuthoredScaffold => {
  const description = args.description || `MCP extension ${args.name}`;
  const manifest: McpServerManifest = {
    $schema: manifestSchemaUrlForType("mcp-server"),
    owner: args.owner,
    type: "mcp-server",
    name: decodeExtensionNameSync(args.name),
    version: INITIAL_EXTENSION_VERSION,
    description,
    license: "MIT",
    server: {
      $schema: MCP_SERVER_REGISTRY_SERVER_SCHEMA_URL,
      name: `${MCP_SERVER_EXAMPLE_NAMESPACE}/${args.name}`,
      description,
      version: INITIAL_EXTENSION_VERSION,
    },
  };
  return {
    subject: "MCP extension",
    contentFiles: [manifestFilenameForType("mcp-server")],
    entryFile: manifestFilenameForType("mcp-server"),
    populate: (stagingPath) =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        yield* stageFileAt({
          path: path.join(stagingPath, manifestFilenameForType("mcp-server")),
          contents: manifestText(manifest),
        });
      }),
  };
};
