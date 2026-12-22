/** Configured consumers constrain writes; other catalog readers remain potential readers. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Equal from "effect/Equal";
import * as Path from "effect/Path";
import * as Predicate from "effect/Predicate";
import {
  AGENTS,
  type NativeConfigReadLocation,
} from "@agentxm/extension-model/unstable/agent-capabilities";
import {
  captureNativeLocationSet,
  CanonicalNativePath,
  type NativeLocationSet,
  resolveNativeReadLocation,
  type NativeDirectoryInputs,
} from "../locations/index.js";
import { makeWorkspaceObservation, observationInputIdentity } from "../operations/index.js";
import { McpConfigInvalid } from "./errors.js";
import {
  hasNativeHookIntroductions,
  interpretNativeHookChanges,
} from "./hooks/reader-semantics.js";
import { validateHooksShape } from "./hooks/managed-groups.js";
import { antigravityMcpEntryProblem, interpretNativeMcpEntry } from "./mcps/reader-semantics.js";
import {
  invalidNativeConfig,
  parseNativeConfigRoot,
  withProposedNativeText,
} from "./native-config-syntax.js";

interface NativeConfigReader {
  readonly agentId: string;
  readonly kind: "hook" | "mcp-server" | "permissions";
  readonly alias: string;
  readonly format: NativeConfigReadLocation["format"];
  readonly configured: boolean;
  readonly settingsKey?: string;
}

const valueAtPath = (
  root: Readonly<Record<string, unknown>>,
  keys: ReadonlyArray<string>,
): unknown => {
  let value: unknown = root;
  for (const key of keys) {
    if (!Predicate.isObject(value)) return undefined;
    value = Object.entries(value).find(([name]) => name === key)?.[1];
  }
  return value;
};

const grammarFamily = (format: NativeConfigReadLocation["format"] | "text") =>
  format === "yaml" || format === "toml" || format === "text" ? format : "json";

interface NativeReaderSelection {
  readonly workspaceRoot: string;
  readonly nativeDirectoryInputs: NativeDirectoryInputs;
  readonly scope: "project" | "user";
  readonly configuredAgentIds: ReadonlyArray<string>;
}

interface NativeReaderProposal {
  readonly physicalPath: string;
  readonly writerFormat: NativeConfigReadLocation["format"] | "text";
  readonly raw: string;
  readonly proposedRaw?: string;
  readonly preserveMcpSemantics?: boolean;
}

const observedCatalogPaths = makeWorkspaceObservation<NativeLocationSet, never>();

const selectReaders = (args: NativeReaderSelection, includePotential: boolean) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const declaredReaders = AGENTS.flatMap((agent) => {
      if (!includePotential && !args.configuredAgentIds.includes(agent.id)) return [];
      const declarations: Array<{
        readonly kind: NativeConfigReader["kind"];
        readonly file: NativeConfigReadLocation;
      }> = [];
      const mcp = agent.capabilities["mcp-server"].native;
      if ("locations" in mcp)
        for (const file of mcp.locations) declarations.push({ kind: "mcp-server", file });
      const hook = agent.capabilities.hook.native;
      if ("locations" in hook)
        for (const file of hook.locations) declarations.push({ kind: "hook", file });
      const permissions = agent.permissions.native;
      if ("locations" in permissions)
        for (const file of permissions.locations) declarations.push({ kind: "permissions", file });
      return declarations.flatMap((declaration) => {
        if (!includePotential && declaration.file.applicability.kind !== "always") return [];
        const location = resolveNativeReadLocation(
          path,
          agent.id,
          declaration.file,
          args,
          args.nativeDirectoryInputs,
          { includeConditional: true },
        );
        return location === undefined ? [] : [{ agent, declaration, location }];
      });
    });
    const referents = [...new Set(declaredReaders.map(({ location }) => location.path))].sort();
    const canonical = yield* CanonicalNativePath;
    const observations = yield* observedCatalogPaths(
      JSON.stringify([observationInputIdentity(canonical), args.workspaceRoot, referents]),
      captureNativeLocationSet({ workspaceRoot: args.workspaceRoot, referents }),
    );
    return { declaredReaders, observations };
  });

const validateReaders = (
  selection: Effect.Success<ReturnType<typeof selectReaders>>,
  args: NativeReaderSelection & NativeReaderProposal,
) =>
  Effect.gen(function* () {
    const { declaredReaders, observations } = selection;
    const readers: NativeConfigReader[] = [];
    const entrySemantics = new Map<string, unknown>();
    for (const { agent, declaration, location } of declaredReaders) {
      const configured =
        args.configuredAgentIds.includes(agent.id) &&
        declaration.file.applicability.kind === "always";
      const mcp = agent.capabilities["mcp-server"].native;
      const hook = agent.capabilities.hook.native;
      const alias = location.path;
      const resolved = yield* observations.referent(alias).pipe(Effect.option);
      if (Option.isNone(resolved) || resolved.value !== args.physicalPath) continue;
      const reader = {
        agentId: agent.id,
        kind: declaration.kind,
        alias,
        format: declaration.file.format,
        configured,
        ...(declaration.file.keyPath === undefined || declaration.file.keyPath.length !== 1
          ? {}
          : { settingsKey: declaration.file.keyPath[0] }),
      };
      if (!configured) {
        readers.push(reader);
        continue;
      }
      if (
        args.proposedRaw === undefined &&
        grammarFamily(reader.format) !== grammarFamily(args.writerFormat)
      )
        return yield* new McpConfigInvalid({
          detail: `Native location ${args.physicalPath} cannot share ${args.writerFormat} output with ${agent.id}'s ${reader.format} reader`,
        });
      const parsed: Array<Readonly<Record<string, unknown>>> = [];
      for (const raw of args.proposedRaw === undefined
        ? [args.raw]
        : [args.raw, args.proposedRaw]) {
        const root = yield* parseNativeConfigRoot({
          source: args.physicalPath,
          format: reader.format,
          raw,
          onFailure: invalidNativeConfig(reader.format, alias),
        });
        parsed.push(root);
        if (reader.kind === "hook" && reader.settingsKey !== undefined)
          yield* validateHooksShape(alias, reader.settingsKey, root).pipe(
            Effect.mapError(
              (cause) =>
                new McpConfigInvalid({
                  detail: `Native Hook reader ${agent.id} cannot parse ${alias}`,
                  cause,
                }),
            ),
          );
        if (reader.kind === "mcp-server" && declaration.file.keyPath !== undefined) {
          const value = valueAtPath(root, declaration.file.keyPath);
          if (value !== undefined && !Predicate.isObject(value))
            return yield* new McpConfigInvalid({
              detail: `Native MCP reader ${agent.id} requires object ${declaration.file.keyPath.join(".")} in ${alias}`,
            });
        }
      }
      if (
        reader.kind === "hook" &&
        declaration.file.keyPath !== undefined &&
        args.proposedRaw !== undefined
      ) {
        const before = valueAtPath(parsed[0] ?? {}, declaration.file.keyPath);
        const after = valueAtPath(parsed[1] ?? {}, declaration.file.keyPath);
        const beforeEvents = Predicate.isObject(before) ? Object.entries(before) : [];
        const afterEvents = Predicate.isObject(after) ? Object.entries(after) : [];
        for (const [name, groups] of afterEvents) {
          const priorGroups = beforeEvents.find(([priorName]) => priorName === name)?.[1];
          if (Equal.equals(priorGroups, groups) || !hasNativeHookIntroductions(priorGroups, groups))
            continue;
          const event =
            "events" in hook
              ? hook.events.find(
                  ({ nativeName, mechanism }) =>
                    nativeName === name && mechanism === "command-stdin",
                )
              : undefined;
          const dialect = "entryDialect" in hook ? hook.entryDialect : null;
          if (event === undefined || dialect === null || !("tools" in hook))
            return yield* new McpConfigInvalid({
              detail: `Native Hook reader ${agent.id} has no verified semantics for modified ${name} in ${alias}`,
            });
          const interpreted = interpretNativeHookChanges({
            before: priorGroups,
            after: groups,
            event,
            tools: hook.tools,
            dialect,
          });
          if (Option.isNone(interpreted))
            return yield* new McpConfigInvalid({
              detail: `Native Hook reader ${agent.id} cannot interpret modified ${name} in ${alias}`,
            });
          const key = JSON.stringify(["hook", ...declaration.file.keyPath, name]);
          const prior = entrySemantics.get(key);
          if (prior !== undefined && !Equal.equals(prior, interpreted.value))
            return yield* new McpConfigInvalid({
              detail: `Native Hook readers disagree on the meaning of ${name} in ${alias}`,
            });
          entrySemantics.set(key, interpreted.value);
        }
      }
      if (
        reader.kind === "mcp-server" &&
        declaration.file.keyPath !== undefined &&
        args.proposedRaw !== undefined
      ) {
        const before = valueAtPath(parsed[0] ?? {}, declaration.file.keyPath);
        const after = valueAtPath(parsed[1] ?? {}, declaration.file.keyPath);
        const beforeEntries = Predicate.isObject(before) ? Object.entries(before) : [];
        const afterEntries = Predicate.isObject(after) ? Object.entries(after) : [];
        const recipe = "entryDialect" in mcp ? mcp.entryDialect : null;
        if (
          args.preserveMcpSemantics === true &&
          beforeEntries.some(([name]) => !afterEntries.some(([afterName]) => afterName === name))
        )
          return yield* new McpConfigInvalid({
            detail: `Native MCP adoption removes an existing invocation for ${agent.id}`,
          });
        if (recipe !== null) {
          for (const [name, prior] of beforeEntries) {
            if (Equal.equals(prior, afterEntries.find(([next]) => next === name)?.[1])) continue;
            const problem = antigravityMcpEntryProblem(agent.id, recipe, prior);
            if (problem !== undefined)
              return yield* new McpConfigInvalid({
                detail: `Cannot change ${name} in ${alias}. ${problem}`,
              });
          }
        }
        for (const [name, entry] of afterEntries) {
          if (Equal.equals(beforeEntries.find(([priorName]) => priorName === name)?.[1], entry))
            continue;
          if (recipe === null || !("transports" in mcp))
            return yield* new McpConfigInvalid({
              detail: `Native MCP reader ${agent.id} has no verified entry dialect for modified ${declaration.file.keyPath.join(".")}.${name} in ${alias}`,
            });
          const interpreted = interpretNativeMcpEntry({
            entry,
            config: recipe,
            transports: mcp.transports,
            ...(!("mcpEnvExpansion" in mcp) || mcp.mcpEnvExpansion === undefined
              ? {}
              : { envExpansion: mcp.mcpEnvExpansion }),
          });
          if (Option.isNone(interpreted))
            return yield* new McpConfigInvalid({
              detail: `Native MCP reader ${agent.id} cannot interpret modified ${declaration.file.keyPath.join(".")}.${name} in ${alias}`,
            });
          if (
            args.preserveMcpSemantics === true &&
            beforeEntries.some(([priorName]) => priorName === name)
          ) {
            const original = interpretNativeMcpEntry({
              entry: beforeEntries.find(([priorName]) => priorName === name)?.[1],
              config: recipe,
              transports: mcp.transports,
              ...(!("mcpEnvExpansion" in mcp) || mcp.mcpEnvExpansion === undefined
                ? {}
                : { envExpansion: mcp.mcpEnvExpansion }),
            });
            if (Option.isNone(original) || !Equal.equals(original.value, interpreted.value))
              return yield* new McpConfigInvalid({
                detail: `Native MCP adoption changes invocation semantics for ${agent.id}`,
              });
          }
          const key = JSON.stringify(["mcp-server", ...declaration.file.keyPath, name]);
          const prior = entrySemantics.get(key);
          if (prior !== undefined && !Equal.equals(prior, interpreted.value))
            return yield* new McpConfigInvalid({
              detail: `Native MCP readers disagree on the meaning of ${declaration.file.keyPath.join(".")}.${name} in ${alias}`,
            });
          entrySemantics.set(key, interpreted.value);
        }
      }
      readers.push(reader);
    }
    return readers;
  }).pipe(withProposedNativeText(args.raw, args.proposedRaw));

/** Inspect both configured constraints and potential consumers for publication reporting. */
export const preflightNativeConfigReaders = (args: NativeReaderSelection & NativeReaderProposal) =>
  Effect.flatMap(selectReaders(args, true), (selection) => validateReaders(selection, args));

/** The physical aliases constraining these proposals, for this read-only validation. */
export const selectConfiguredNativeReaderCheck = (args: NativeReaderSelection) =>
  Effect.map(
    selectReaders(args, false),
    (selection) => (proposal: NativeReaderProposal) =>
      Effect.asVoid(validateReaders(selection, { ...args, ...proposal })),
  );

/**
 * Check the proposed native document against every configured reader. Incompatible readers fail
 * with McpConfigInvalid.
 */
export const checkConfiguredNativeReaders = (args: NativeReaderSelection & NativeReaderProposal) =>
  Effect.flatMap(selectConfiguredNativeReaderCheck(args), (check) => check(args));
