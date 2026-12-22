/**
 * Agent MCP config writer.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { writeFilePreservingIdentity } from "@agentxm/host-primitives";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Equal from "effect/Equal";
import * as Predicate from "effect/Predicate";
import { applyEdits, modify } from "jsonc-parser";
import {
  McpConfigInvalid,
  McpConfigIoFailed,
  WriteBackupRetained,
  type NativeFormatFailure,
} from "../errors.js";
import { runWithTransientFileBackup } from "../transient-backup.js";
import {
  withNativeConfigPublicationView,
  withNativeConfigReadView,
  withProposedNativeText,
} from "../native-config-syntax.js";
import {
  NativeWriteAuthority,
  prepareNativeFileWrite,
  type NativeArtifactChange,
} from "../native-write-authority.js";
import { editNativeTomlMcpEntry, detachNativeTomlMcpEntry } from "./toml-adoption.js";
import { deleteYamlEntry, readYamlEntry, setYamlEntry, setYamlScalar } from "../yaml.js";
import {
  decodeJsonMcpConfig,
  readNativeMcpConfig,
  readNativeMcpDocument,
  readNativeMcpValues,
  resolveAgentMcpConfigTargetPath,
  recheckMcpConfigTargetPaths,
} from "./native-config.js";
import type {
  McpActivationField,
  McpConfigTarget,
  McpServersPath,
} from "@agentxm/extension-model/unstable/agent-capabilities";
import { isStructuralInsertion, type NativeLocationOutcome } from "../../locations/index.js";

export interface WriteAgentMcpConfigArgs {
  readonly workspaceRoot: string;
  readonly serverName: string;
  readonly serversPath: McpServersPath;
  readonly target: McpConfigTarget;
  readonly entry: Readonly<Record<string, unknown>>;

  /** Declared routes resolving to this physical native target. */
  readonly aliases?: ReadonlyArray<string>;
  /** Optional import preimage, bound to the exact observed entry and physical file. */
  readonly adoption?: {
    readonly filePath: string;
    readonly expectedEntry: Readonly<Record<string, unknown>>;
  };
}

interface RemoveAgentMcpConfigArgs {
  /** Declared routes resolving to this physical native target. */
  readonly aliases?: ReadonlyArray<string>;
  readonly workspaceRoot: string;
  readonly serverName: string;
  readonly serversPath: McpServersPath;
  readonly target: McpConfigTarget;
  readonly activationField: McpActivationField;
  readonly disableOnly: boolean;
  readonly dryRun?: boolean;
}

/** One native MCP declaration discovered for conversion into an extension. */
export interface AgentMcpConfigEntryRef {
  readonly filePath: string;
  readonly serversPath: McpServersPath;
  readonly name: string;
  readonly target: McpConfigTarget;
  readonly expectedEntry: Readonly<Record<string, unknown>>;
}

export interface RetireAgentMcpConfigArgs {
  readonly workspaceRoot: string;
  readonly serverName: string;
  readonly serversPath: McpServersPath;
  readonly target: McpConfigTarget;
  readonly adoption: {
    readonly filePath: string;
    readonly expectedEntry: Readonly<Record<string, unknown>>;
  };
}

interface AgentMcpConfigWriteTarget {
  readonly path: string;
  readonly change: NativeArtifactChange;
  readonly nativeLocation?: NativeLocationOutcome;
}

export interface AgentMcpConfigWriteResult {
  readonly targets: ReadonlyArray<AgentMcpConfigWriteTarget>;
}

const jsonFormatting = (raw: string) => ({
  insertSpaces: true,
  tabSize: 2,
  eol: raw.includes("\r\n") ? "\r\n" : "\n",
});

const writeIfChanged = (
  configPath: string,
  targetPath: string,
  before: Option.Option<string>,
  newRaw: string,
): Effect.Effect<
  AgentMcpConfigWriteResult,
  NativeFormatFailure,
  FileSystem.FileSystem | Path.Path | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const oldRaw = Option.getOrElse(before, () => "");
    if (oldRaw === newRaw) return { targets: [] };
    const fs = yield* FileSystem.FileSystem;
    const authority = yield* NativeWriteAuthority;
    yield* prepareNativeFileWrite(authority, configPath, before);
    yield* runWithTransientFileBackup({
      sourcePath: configPath,
      oldRaw,
      newRaw,
      tempPrefix: "axm-mcp-config-backup-",
      operation: writeFilePreservingIdentity(fs, {
        targetPath: configPath,
        content: newRaw,
        onPublished: (publication) =>
          authority.record(
            { path: configPath, change: Option.isNone(before) ? "created" : "modified" },
            publication,
          ),
        mapError: (cause) =>
          new McpConfigIoFailed({ detail: `Failed to write MCP config: ${configPath}`, cause }),
      }),
      onBackupRetained: (error, backupPath) =>
        new WriteBackupRetained({ backupPath, cause: error }),
    });
    return {
      targets: [
        {
          path: targetPath,
          change: Option.isNone(before) ? "created" : "updated",
        },
      ],
    } satisfies AgentMcpConfigWriteResult;
  }).pipe(Effect.uninterruptible);

const upsertJsonLike = (args: {
  readonly configPath: string;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly entry: Readonly<Record<string, unknown>>;
  readonly format: McpConfigTarget["format"];
}): Effect.Effect<
  {
    readonly next: string;
    /** True only when `next` is the formatted edit already judged structural against `raw`. */
    readonly structuralChecked: boolean;
  },
  McpConfigInvalid
> =>
  Effect.gen(function* () {
    const blank = args.raw.trim().length === 0;
    const initial = blank ? "{}\n" : args.raw;
    if (!blank)
      yield* decodeJsonMcpConfig(args.configPath, args.raw, args.serversPath, args.format);
    const formatted = applyEdits(
      initial,
      modify(initial, [...args.serversPath, args.serverName], args.entry, {
        formattingOptions: jsonFormatting(initial),
      }),
    );
    return isStructuralInsertion(initial, formatted)
      ? { next: formatted, structuralChecked: !blank }
      : {
          next: applyEdits(
            initial,
            modify(initial, [...args.serversPath, args.serverName], args.entry, {}),
          ),
          structuralChecked: false,
        };
  });

const removeJsonLike = (args: {
  readonly configPath: string;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly activationField: McpActivationField;
  readonly disableOnly: boolean;
  readonly format: McpConfigTarget["format"];
}): Effect.Effect<string, McpConfigInvalid> =>
  Effect.gen(function* () {
    if (args.raw.trim().length === 0) return args.raw;
    const { servers } = yield* decodeJsonMcpConfig(
      args.configPath,
      args.raw,
      args.serversPath,
      args.format,
    );
    const existing = servers?.[args.serverName];
    if (existing === undefined) return args.raw;
    const activation = args.activationField.required;
    if (args.disableOnly && activation !== null) {
      return applyEdits(
        args.raw,
        modify(
          args.raw,
          [...args.serversPath, args.serverName, activation.name],
          activation.disabled,
          {
            formattingOptions: jsonFormatting(args.raw),
          },
        ),
      );
    }
    return applyEdits(
      args.raw,
      modify(args.raw, [...args.serversPath, args.serverName], undefined, {
        formattingOptions: jsonFormatting(args.raw),
      }),
    );
  });

const retireJsonLike = (args: {
  readonly configPath: string;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly format: McpConfigTarget["format"];
}): Effect.Effect<string, McpConfigInvalid> =>
  Effect.gen(function* () {
    const { servers } = yield* decodeJsonMcpConfig(
      args.configPath,
      args.raw,
      args.serversPath,
      args.format,
    );
    if (servers?.[args.serverName] === undefined) return args.raw;
    return applyEdits(
      args.raw,
      modify(args.raw, [...args.serversPath, args.serverName], undefined, {
        formattingOptions: jsonFormatting(args.raw),
      }),
    );
  });

const mapYamlError = (configPath: string, error: unknown): McpConfigInvalid =>
  new McpConfigInvalid({
    detail: `Invalid MCP config YAML: ${configPath}`,
    cause: error,
  });

const upsertYaml = (args: {
  readonly configPath: string;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly entry: Readonly<Record<string, unknown>>;
}): Effect.Effect<string, McpConfigInvalid> =>
  Effect.try({
    try: () => setYamlEntry(args.raw, args.serversPath, args.serverName, args.entry),
    catch: (error) => mapYamlError(args.configPath, error),
  });

const removeYaml = (args: {
  readonly configPath: string;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly activationField: McpActivationField;
  readonly disableOnly: boolean;
}): Effect.Effect<string, McpConfigInvalid> =>
  Effect.try({
    try: () => {
      if (args.raw.trim().length === 0) return args.raw;
      const existing = readYamlEntry(args.raw, args.serversPath, args.serverName);
      if (existing === undefined) return args.raw;
      const activation = args.activationField.required;
      if (args.disableOnly && activation !== null) {
        return setYamlScalar(
          args.raw,
          [...args.serversPath, args.serverName, activation.name],
          activation.disabled,
        );
      }
      return deleteYamlEntry(args.raw, args.serversPath, args.serverName);
    },
    catch: (error) => mapYamlError(args.configPath, error),
  });

const retireYaml = (args: {
  readonly configPath: string;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
}): Effect.Effect<string, McpConfigInvalid> =>
  Effect.try({
    try: () =>
      readYamlEntry(args.raw, args.serversPath, args.serverName) === undefined
        ? args.raw
        : deleteYamlEntry(args.raw, args.serversPath, args.serverName),
    catch: (error) => mapYamlError(args.configPath, error),
  });

const upsertToml = (args: {
  readonly existing: unknown;
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly entry: Readonly<Record<string, unknown>>;
}) =>
  editNativeTomlMcpEntry(args.raw, args.serversPath, args.serverName, args.entry, args.existing);

const removeToml = (args: {
  readonly raw: string;
  readonly serversPath: McpServersPath;
  readonly serverName: string;
  readonly disableOnly: boolean;
  readonly activationField: McpActivationField;
}) =>
  Effect.gen(function* () {
    const values = yield* readNativeMcpValues({
      configPath: "native.toml",
      raw: args.raw,
      format: "toml",
      serversPath: args.serversPath,
    });
    const existing = values[args.serverName];
    if (existing === undefined) return args.raw;
    const activation = args.activationField.required;
    if (args.disableOnly && activation !== null && Predicate.isObject(existing))
      return yield* editNativeTomlMcpEntry(
        args.raw,
        args.serversPath,
        args.serverName,
        {
          ...existing,
          [activation.name]: activation.disabled,
        },
        existing,
      );
    return yield* detachNativeTomlMcpEntry(args.raw, args.serversPath, args.serverName);
  });

const readExisting = (
  configPath: string,
): Effect.Effect<string, McpConfigIoFailed, FileSystem.FileSystem> =>
  readNativeMcpConfig(configPath).pipe(Effect.map(Option.getOrElse(() => "")));

const assertAdoptionCurrent = (
  configPath: string,
  serverName: string,
  existing: unknown,
  adoption: NonNullable<WriteAgentMcpConfigArgs["adoption"]>,
): Effect.Effect<void, McpConfigInvalid> =>
  configPath === adoption.filePath && Equal.equals(existing, adoption.expectedEntry)
    ? Effect.void
    : Effect.fail(
        new McpConfigInvalid({
          detail: `MCP connection ${serverName} changed before adoption at ${configPath}`,
        }),
      );

/** Render the declared entry after validating its native readers and optional import preimage. */
const preserveOtherNativeValues = (args: {
  readonly configPath: string;
  readonly format: McpConfigTarget["format"];
  readonly serversPath: McpServersPath;
  readonly serverNames: ReadonlyArray<string>;
  readonly before: string;
  readonly after: string;
  readonly expectedEntry?: {
    readonly name: string;
    readonly value: Readonly<Record<string, unknown>>;
  };
}) =>
  Effect.gen(function* () {
    const entries = yield* readNativeMcpValues({ ...args, raw: args.after });
    if (
      args.expectedEntry !== undefined &&
      !Equal.equals(entries[args.expectedEntry.name], args.expectedEntry.value)
    )
      return yield* new McpConfigInvalid({
        detail: `The edited MCP entry did not round-trip at ${args.configPath}`,
      });
    const before = yield* readNativeMcpDocument({ ...args, raw: args.before });
    const after = yield* readNativeMcpDocument({ ...args, raw: args.after });
    const foreignValues = (
      root: Readonly<Record<string, unknown>>,
      depth = 0,
    ): Readonly<Record<string, unknown>> =>
      Object.fromEntries(
        Object.entries(root).flatMap(([key, value]) => {
          if (depth === args.serversPath.length)
            return args.serverNames.includes(key) ? [] : [[key, value]];
          if (key !== args.serversPath[depth] || !Predicate.isObject(value)) return [[key, value]];
          const retained = foreignValues(value, depth + 1);
          return Object.keys(retained).length === 0 ? [] : [[key, retained]];
        }),
      );
    if (!Equal.equals(foreignValues(before), foreignValues(after)))
      return yield* new McpConfigInvalid({
        detail: `Cannot change MCP entries without changing unrelated values at ${args.configPath}`,
      });
  }).pipe(withProposedNativeText(args.before, args.after));

export const prepareMcpWrite = (args: WriteAgentMcpConfigArgs, configPath: string, raw: string) =>
  Effect.gen(function* () {
    const { target } = args;
    const values = yield* readNativeMcpValues({
      configPath,
      raw,
      format: target.format,
      serversPath: args.serversPath,
    });
    const existing = values[args.serverName];
    if (args.adoption !== undefined) {
      yield* assertAdoptionCurrent(configPath, args.serverName, existing, args.adoption);
    }
    if (Equal.equals(existing, args.entry)) return raw;
    const renderArgs = {
      configPath,
      raw,
      serversPath: args.serversPath,
      serverName: args.serverName,
      entry: args.entry,
    };
    const { next, structuralChecked } = yield* Effect.gen(function* () {
      switch (target.format) {
        case "toml":
          return { next: yield* upsertToml({ ...renderArgs, existing }), structuralChecked: false };
        case "yaml":
          return { next: yield* upsertYaml(renderArgs), structuralChecked: false };
        case "json":
        case "jsonc":
        case "starlark":
        case "vscode-settings":
          return yield* upsertJsonLike({ ...renderArgs, format: target.format });
      }
    });
    yield* preserveOtherNativeValues({
      configPath,
      format: target.format,
      serversPath: args.serversPath,
      serverNames: [args.serverName],
      expectedEntry: { name: args.serverName, value: args.entry },
      before: raw,
      after: next,
    });
    // A formatted JSON-like edit of a non-blank document was judged on this exact pair.
    if (
      !Object.hasOwn(values, args.serverName) &&
      !structuralChecked &&
      !isStructuralInsertion(raw, next)
    ) {
      return yield* new McpConfigInvalid({
        detail: `Cannot insert MCP connection ${args.serverName} without changing unrelated content at ${configPath}`,
      });
    }
    return next;
  });

const nativeTargetAliases = (
  args: {
    readonly workspaceRoot: string;
    readonly target: McpConfigTarget;
    readonly serverName: string;
    readonly serversPath: McpServersPath;
    readonly aliases?: ReadonlyArray<string>;
  },
  configPath: string,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const declaredPath =
      args.target.scope === "user" && args.target.path.startsWith("~/")
        ? args.target.path.slice(2)
        : args.target.path;
    return {
      path: configPath,
      aliases: args.aliases ?? [path.resolve(args.workspaceRoot, declaredPath)],
    };
  });

const describeNativeResult = (
  args: {
    readonly workspaceRoot: string;
    readonly target: McpConfigTarget;
    readonly serverName: string;
    readonly serversPath: McpServersPath;
    readonly aliases?: ReadonlyArray<string>;
  },
  configPath: string,
  result: AgentMcpConfigWriteResult,
  unitState?: NativeLocationOutcome["state"],
) =>
  Effect.gen(function* () {
    const routes = yield* nativeTargetAliases(args, configPath);
    return {
      targets: result.targets.map((target) => ({
        ...target,
        nativeLocation: {
          scope: args.target.scope,
          address: {
            kind: "key-path",
            path: configPath,
            keys: [...args.serversPath, args.serverName],
          },
          aliases: routes.aliases,
          configuredConsumers: [],
          potentialReaders: [],
          policyReasons: [],
          ownership: "declared",
          proof: "effective-native-declaration",
          state: unitState ?? target.change,
          mechanism: "structured-entry",
          availability: [],
        } satisfies NativeLocationOutcome,
      })),
    };
  });

/** Read-only preflight uses the same authority and complete-file parser as the writer. */
export const validateAgentMcpConfigWrite = (args: WriteAgentMcpConfigArgs) =>
  Effect.gen(function* () {
    const configPath = yield* resolveAgentMcpConfigTargetPath(args.workspaceRoot, args.target);
    return yield* prepareMcpWrite(args, configPath, yield* readExisting(configPath));
  });

/**
 * The proposal validation rendered for one write, bound to the physical path,
 * the exact preimage text (absence as empty), and the write inputs it used.
 */
export interface McpWritePreparation {
  readonly configPath: string;
  readonly raw: string;
  readonly next: string;
  /** Whether the preimage already declared the server. */
  readonly existed: boolean;
  readonly serverName: string;
  readonly serversPath: McpServersPath;
  readonly format: McpConfigTarget["format"];
  readonly entry: Readonly<Record<string, unknown>>;
}

/** A preparation applies only to the same write of the same file with the same preimage. */
const reusablePreparation = (
  args: WriteAgentMcpConfigArgs,
  configPath: string,
  raw: string,
  prepared: McpWritePreparation | undefined,
): prepared is McpWritePreparation =>
  prepared !== undefined &&
  args.adoption === undefined &&
  prepared.configPath === configPath &&
  prepared.raw === raw &&
  prepared.serverName === args.serverName &&
  prepared.serversPath === args.serversPath &&
  prepared.format === args.target.format &&
  prepared.entry === args.entry;

/**
 * Write under the lock from the fresh preimage. A validated proposal is used
 * only when the locked read is byte-identical to the preimage it was rendered
 * from; otherwise the proposal is rendered again from the fresh bytes.
 */
export const writePreparedAgentMcpConfig = (
  args: WriteAgentMcpConfigArgs,
  prepared: McpWritePreparation | undefined,
): Effect.Effect<
  AgentMcpConfigWriteResult,
  NativeFormatFailure,
  FileSystem.FileSystem | Path.Path | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const configPath = yield* resolveAgentMcpConfigTargetPath(args.workspaceRoot, args.target);
    const authority = yield* NativeWriteAuthority;
    return yield* authority.withExclusiveWrite(
      configPath,
      withNativeConfigPublicationView(
        Effect.gen(function* () {
          const before = yield* readNativeMcpConfig(configPath, "write-lock").pipe(
            Effect.withSpan("axm.publish.read-locked-mcp-config"),
          );
          const raw = Option.getOrElse(before, () => "");
          const { next, existed } = reusablePreparation(args, configPath, raw, prepared)
            ? prepared
            : yield* Effect.gen(function* () {
                const values = yield* readNativeMcpValues({
                  configPath,
                  raw,
                  format: args.target.format,
                  serversPath: args.serversPath,
                });
                return {
                  next: yield* prepareMcpWrite(args, configPath, raw),
                  existed: Object.hasOwn(values, args.serverName),
                };
              });
          const result =
            raw === next
              ? { targets: [{ path: args.target.path, change: "unchanged" as const }] }
              : yield* writeIfChanged(configPath, args.target.path, before, next);
          return yield* describeNativeResult(
            args,
            configPath,
            result,
            raw === next ? "unchanged" : existed ? "updated" : "created",
          );
        }),
        "structured",
      ),
    );
  });

/**
 * Publish one MCP entry under native write authority. Admission, syntax and I/O failures stay in
 * the native failure channel.
 */
export const writeAgentMcpConfig = (
  args: WriteAgentMcpConfigArgs,
): Effect.Effect<
  AgentMcpConfigWriteResult,
  NativeFormatFailure,
  FileSystem.FileSystem | Path.Path | NativeWriteAuthority
> => writePreparedAgentMcpConfig(args, undefined);

const renderMcpRemoval = (args: RemoveAgentMcpConfigArgs, configPath: string, raw: string) =>
  Effect.gen(function* () {
    switch (args.target.format) {
      case "toml":
        return yield* removeToml({
          raw,
          serversPath: args.serversPath,
          serverName: args.serverName,
          disableOnly: args.disableOnly,
          activationField: args.activationField,
        });
      case "yaml":
        return yield* removeYaml({
          configPath,
          raw,
          serversPath: args.serversPath,
          serverName: args.serverName,
          activationField: args.activationField,
          disableOnly: args.disableOnly,
        });
      case "json":
      case "jsonc":
      case "starlark":
      case "vscode-settings":
        return yield* removeJsonLike({
          configPath,
          raw,
          serversPath: args.serversPath,
          serverName: args.serverName,
          activationField: args.activationField,
          disableOnly: args.disableOnly,
          format: args.target.format,
        });
    }
  });

export type RemoveAgentMcpConfigsArgs = Omit<RemoveAgentMcpConfigArgs, "serverName"> & {
  readonly serverNames: ReadonlyArray<string>;
};

export const renderMcpRemovals = (
  args: RemoveAgentMcpConfigsArgs,
  configPath: string,
  raw: string,
) =>
  Effect.gen(function* () {
    let next = raw;
    for (const serverName of [...new Set(args.serverNames)].sort()) {
      next = yield* renderMcpRemoval({ ...args, serverName }, configPath, next).pipe(
        withProposedNativeText(raw, next),
      );
    }
    yield* preserveOtherNativeValues({
      configPath,
      format: args.target.format,
      serversPath: args.serversPath,
      serverNames: args.serverNames,
      before: raw,
      after: next,
    });
    return next;
  });

/** Publish one physical file after every selected owned key has been prepared. */
export const removeAgentMcpConfigs = (
  args: RemoveAgentMcpConfigsArgs,
  selection?: { readonly path: string; readonly declaredTargets: ReadonlyArray<McpConfigTarget> },
): Effect.Effect<
  AgentMcpConfigWriteResult,
  NativeFormatFailure,
  FileSystem.FileSystem | Path.Path | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const configPath = yield* resolveAgentMcpConfigTargetPath(args.workspaceRoot, args.target);
    if (selection && configPath !== selection.path)
      return yield* new McpConfigInvalid({
        detail: `MCP location changed before removal: ${args.target.path}`,
      });
    const perform = Effect.gen(function* () {
      const before = yield* args.dryRun === true
        ? readNativeMcpConfig(configPath)
        : readNativeMcpConfig(configPath, "write-lock").pipe(
            Effect.withSpan("axm.publish.read-locked-mcp-config"),
          );
      // Recheck the declared routes after the locked read: a native alias can change
      // while waiting for the lock or during that read, even when the selected bytes match.
      yield* recheckMcpConfigTargetPaths(
        args.workspaceRoot,
        selection?.declaredTargets ?? [args.target],
        configPath,
        "removal",
      );
      const raw = Option.getOrElse(before, () => "");
      const values = yield* readNativeMcpValues({
        configPath,
        raw,
        format: args.target.format,
        serversPath: args.serversPath,
      });
      const names = [...new Set(args.serverNames)]
        .filter((name) => Object.hasOwn(values, name))
        .sort();
      const rendered = yield* renderMcpRemovals(args, configPath, raw);
      if (raw === rendered) return { targets: [] };
      const result: AgentMcpConfigWriteResult =
        args.dryRun === true
          ? { targets: [{ path: args.target.path, change: "updated" }] }
          : yield* writeIfChanged(configPath, args.target.path, before, rendered);
      const outcomes = yield* Effect.forEach(names, (serverName) =>
        describeNativeResult(
          { ...args, serverName },
          configPath,
          result,
          args.disableOnly && args.activationField.required !== null ? "updated" : "removed",
        ),
      );
      return { targets: outcomes.flatMap((outcome) => outcome.targets) };
    });
    if (args.dryRun === true) return yield* withNativeConfigReadView(perform);
    const authority = yield* NativeWriteAuthority;
    return yield* authority.withExclusiveWrite(
      configPath,
      withNativeConfigPublicationView(perform, "structured"),
    );
  });

/** Retire only the exact declaration explicitly selected for conversion. */
export const retireAgentMcpConfig = (
  args: RetireAgentMcpConfigArgs,
): Effect.Effect<
  AgentMcpConfigWriteResult,
  NativeFormatFailure,
  FileSystem.FileSystem | Path.Path | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const configPath = yield* resolveAgentMcpConfigTargetPath(args.workspaceRoot, args.target);
    const authority = yield* NativeWriteAuthority;
    return yield* authority
      .withExclusiveWrite(
        configPath,
        withNativeConfigPublicationView(
          Effect.gen(function* () {
            const before = yield* readNativeMcpConfig(configPath, "write-lock").pipe(
              Effect.withSpan("axm.publish.read-locked-mcp-config"),
            );
            const raw = Option.getOrElse(before, () => "");
            const values = yield* readNativeMcpValues({
              configPath,
              raw,
              format: args.target.format,
              serversPath: args.serversPath,
            });
            yield* assertAdoptionCurrent(
              configPath,
              args.serverName,
              values[args.serverName],
              args.adoption,
            );
            const next = yield* Effect.gen(function* () {
              switch (args.target.format) {
                case "toml":
                  return yield* detachNativeTomlMcpEntry(raw, args.serversPath, args.serverName);
                case "yaml":
                  return yield* retireYaml({
                    configPath,
                    raw,
                    serversPath: args.serversPath,
                    serverName: args.serverName,
                  });
                case "json":
                case "jsonc":
                case "starlark":
                case "vscode-settings":
                  return yield* retireJsonLike({
                    configPath,
                    raw,
                    serversPath: args.serversPath,
                    serverName: args.serverName,
                    format: args.target.format,
                  });
              }
            });
            yield* preserveOtherNativeValues({
              configPath,
              format: args.target.format,
              serversPath: args.serversPath,
              serverNames: [args.serverName],
              before: raw,
              after: next,
            });
            return yield* writeIfChanged(configPath, args.target.path, before, next);
          }),
          "structured",
        ),
      )
      .pipe(Effect.flatMap((result) => describeNativeResult(args, configPath, result, "removed")));
  });
