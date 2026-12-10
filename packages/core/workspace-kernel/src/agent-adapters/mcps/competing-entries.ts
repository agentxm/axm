/** Read competing native declarations without executing them or acquiring ownership. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as FileSystem from "effect/FileSystem";
import { McpConfigIoFailed } from "../errors.js";
import {
  findGitRoot,
  NativeResolutionRoot,
  resolveNativeReferent,
  type NativeLocationError,
} from "../../locations/index.js";
import type { McpConfigTarget } from "@agentxm/extension-model/unstable/agent-capabilities";
import { readNativeMcpConfig, readNativeMcpValues, decodeJsonMcpConfig } from "./native-config.js";
import { isLexicallyWithin } from "@agentxm/host-primitives";

export interface CompetingMcpEntry {
  readonly name: string;
  readonly reason: string;
  readonly blocks: boolean;
}

/**
 * How one competing-entry read observes native files: the bytes of an exact
 * path spelling, absent as none, and the physical referent of an exact path
 * spelling. A caller that checks several members within one resolution
 * supplies observations it shares across them; by default each is live.
 */
export interface CompetingMcpObservation {
  readonly read: (
    configPath: string,
  ) => Effect.Effect<Option.Option<string>, McpConfigIoFailed, FileSystem.FileSystem>;
  readonly referent: (
    configPath: string,
  ) => Effect.Effect<string, NativeLocationError, FileSystem.FileSystem | Path.Path>;
}

const liveObservation: CompetingMcpObservation = {
  read: readNativeMcpConfig,
  referent: resolveNativeReferent,
};

export const readCompetingMcpEntries = (
  args: {
    readonly agentId: string;
    readonly target: McpConfigTarget;
    readonly serversPath: ReadonlyArray<string>;
    readonly locations: ReadonlyArray<{
      readonly path: string;
      readonly format: McpConfigTarget["format"];
      readonly serversPath: ReadonlyArray<string>;
    }>;
    readonly workspaceRoot: string;
    readonly userHome?: string | undefined;
    readonly claudeConfigRoot?: string | undefined;
  },
  observe: CompetingMcpObservation = liveObservation,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const capturedRoot = yield* NativeResolutionRoot;
    const observable = (candidate: string) =>
      capturedRoot === undefined || isLexicallyWithin(path, capturedRoot, candidate);
    const results: Array<CompetingMcpEntry> = [];
    if (args.agentId === "github-copilot-cli" && args.target.scope === "project") {
      const raw = yield* observe.read(args.target.path);
      if (Option.isSome(raw)) {
        const decoded = yield* decodeJsonMcpConfig(
          args.target.path,
          raw.value,
          ["mcpServers"],
          args.target.format,
        );
        if (decoded.servers === undefined && Object.keys(decoded.root).length > 0)
          results.push({
            name: "*",
            blocks: true,
            reason: `github-copilot-cli: bare-root configuration at ${args.target.path} cannot receive a nested mcpServers map without hiding existing entries. Convert the native file explicitly before projection; it remains untouched.`,
          });
      }
      const gitRoot = yield* findGitRoot(args.workspaceRoot, { continueTo: observable }).pipe(
        Effect.mapError(
          (cause) =>
            new McpConfigIoFailed({
              detail: "Cannot inspect Copilot ancestor configuration boundary",
              cause,
            }),
        ),
      );
      // Ancestors above the workspace up to its checkout root also configure Copilot.
      const ancestors: Array<string> = [];
      if (Option.isSome(gitRoot))
        for (let directory = path.resolve(args.workspaceRoot); directory !== gitRoot.value;) {
          directory = path.dirname(directory);
          ancestors.push(directory);
        }
      for (const ancestorDirectory of ancestors) {
        for (const relative of [".mcp.json", ".github/mcp.json"]) {
          const configPath = path.join(ancestorDirectory, relative);
          const ancestor = yield* observe.read(configPath);
          if (Option.isNone(ancestor)) continue;
          const decoded = yield* decodeJsonMcpConfig(
            configPath,
            ancestor.value,
            ["mcpServers"],
            "json",
          );
          for (const name of Object.keys(decoded.servers ?? decoded.root))
            results.push({
              name,
              blocks: false,
              reason: `github-copilot-cli: ${args.target.path} takes precedence over inherited entry at ${configPath} when launched from this workspace. The ancestor entry remains untouched.`,
            });
        }
      }
    }
    for (const location of args.locations) {
      if (!observable(location.path)) continue;
      const raw = yield* observe.read(location.path);
      if (Option.isNone(raw)) continue;
      const values = yield* readNativeMcpValues({
        ...location,
        configPath: location.path,
        raw: raw.value,
      });
      const names = Object.keys(values);
      if (names.length === 0 && location.format === args.target.format) continue;
      const sameContainer =
        location.serversPath.length === args.serversPath.length &&
        location.serversPath.every((key, index) => key === args.serversPath[index]);
      const compatibleGrammar =
        location.format === args.target.format ||
        [location.format, args.target.format].every(
          (format) => format === "json" || format === "jsonc",
        );
      if (sameContainer && compatibleGrammar) {
        const physical = yield* observe
          .referent(location.path)
          .pipe(
            Effect.mapError(
              (cause) =>
                new McpConfigIoFailed({ detail: "Cannot inspect competing MCP location", cause }),
            ),
          );
        if (physical === args.target.path) {
          // The same named entries under the same container are one declaration.
          // Both grammars must accept the actual bytes, including strict JSON
          // readers; the location's grammar has already accepted them, so only a
          // different target grammar checks them again.
          if (location.format !== args.target.format)
            yield* readNativeMcpValues({
              ...location,
              configPath: location.path,
              format: args.target.format,
              raw: raw.value,
            });
          continue;
        }
      }
      // Copilot documents .mcp.json winning over .github/mcp.json at the same root.
      const lower =
        args.agentId === "github-copilot-cli" &&
        location.path === path.join(args.workspaceRoot, ".github/mcp.json");
      for (const name of names)
        results.push({
          name,
          blocks: !lower,
          reason: lower
            ? `${args.agentId}: ${args.target.path} takes precedence over the same-name entry at ${location.path}; the other entry remains untouched.`
            : `${args.agentId}: competing entry at ${location.path}; effective precedence is unverified. Resolve the duplicate before projecting to ${args.target.path}.`,
        });
    }
    if (
      args.agentId === "claude-code" &&
      args.target.scope === "project" &&
      args.userHome !== undefined
    ) {
      const configPath =
        args.claudeConfigRoot === undefined
          ? path.join(args.userHome, ".claude.json")
          : path.resolve(args.userHome, args.claudeConfigRoot, ".claude.json");
      if (!observable(configPath)) return results;
      const raw = yield* observe.read(configPath);
      if (Option.isSome(raw)) {
        const values = yield* readNativeMcpValues({
          format: "json",
          configPath,
          raw: raw.value,
          serversPath: ["projects", args.workspaceRoot, "mcpServers"],
        });
        for (const name of Object.keys(values))
          results.push({
            name,
            blocks: true,
            reason: `claude-code: local-scope entry at ${configPath} under projects[${JSON.stringify(args.workspaceRoot)}].mcpServers is the effective winner over ${args.target.path}. It remains untouched.`,
          });
      }
    }
    return results;
  });
