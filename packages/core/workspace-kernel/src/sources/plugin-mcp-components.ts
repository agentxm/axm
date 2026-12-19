import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type { NativeMcpComponent } from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import { PluginMcpContainerSchema } from "../agent-adapters/index.js";
import type { PluginSkillDistribution } from "./plugin-distribution.js";
import { SourceNotResolvable } from "./errors.js";
import { isLexicallyWithin } from "@agentxm/host-primitives";

/**
 * Portable MCP discovery reads keys only; entry semantics belong to requested activation.
 * `distribution` is the one read from `directory`, whose resolved root bounds the configuration.
 */
export const discoverPluginMcpComponents = (
  directory: string,
  distribution: PluginSkillDistribution,
) =>
  Effect.gen(function* () {
    // Vendor-specific MCP loaders have additional merge and variable semantics.
    // The portable fixed location is independent of those host extensions.
    if (distribution.format !== "agent-plugins") return [];
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const invalid = (detail: string, cause?: unknown) =>
      new SourceNotResolvable({ category: "validation", detail, cause });
    const configPath = "mcp.json";
    const config = path.join(directory, configPath);
    if (
      !(yield* fs
        .exists(config)
        .pipe(
          Effect.mapError((cause) => invalid("Cannot inspect plugin MCP configuration", cause)),
        ))
    )
      return [];
    const physical = yield* fs
      .realPath(config)
      .pipe(Effect.mapError((cause) => invalid("Cannot resolve plugin MCP configuration", cause)));
    if (!isLexicallyWithin(path, distribution.resolvedRoot, physical))
      return yield* invalid("Plugin MCP configuration escapes its package");
    const raw = yield* fs
      .readFileString(config)
      .pipe(Effect.mapError((cause) => invalid("Cannot read plugin MCP configuration", cause)));
    const parsed = yield* Schema.decodeUnknownEffect(
      Schema.fromJsonString(PluginMcpContainerSchema),
    )(raw, {
      onExcessProperty: "error",
    }).pipe(Effect.mapError((cause) => invalid("Invalid Agent Plugins MCP configuration", cause)));
    return Object.keys(parsed.mcpServers)
      .filter((name) => name.length > 0)
      .sort()
      .map((name): NativeMcpComponent => ({
        format: "agent-plugins",
        configPath,
        name,
      }));
  });
