/** Literal CLI conveniences over the canonical typed MCP invocation contract. */
import * as Equal from "effect/Equal";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  McpConnectionSchema,
  McpValueSchema,
  validateMcpConnection,
  type McpAuth,
  type McpConnection,
  type McpValue,
} from "@agentxm/workspace-kernel/agent-adapters";
import type { McpServerEntry } from "@agentxm/workspace-kernel/workspace-state";
import type { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { configurationRefused } from "../errors.js";

const usageError = (detail: string) => configurationRefused({ category: "usage", detail });
const refuse = (detail: string) => Result.fail(usageError(detail));

const parseInlineMcpEnv = (
  values: ReadonlyArray<string>,
): Result.Result<Readonly<Record<string, McpValue>>, OperationRefused> => {
  const result: Record<string, McpValue> = {};
  for (const item of values) {
    const separator = item.indexOf("=");
    const name = separator < 0 ? item : item.slice(0, separator);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) || Object.hasOwn(result, name))
      return refuse("Environment names must be valid and unique");
    result[name] = separator < 0 ? { env: name } : item.slice(separator + 1);
  }
  return Result.succeed(result);
};

const parseInlineMcpHeaders = (
  values: ReadonlyArray<string>,
  references: ReadonlyArray<string> = [],
): Result.Result<Readonly<Record<string, McpValue>>, OperationRefused> =>
  Result.gen(function* () {
    const result: Record<string, McpValue> = {};
    const names = new Set<string>();
    for (const [items, symbolic] of [
      [values, false],
      [references, true],
    ] as const) {
      for (const item of items) {
        const separator = item.indexOf("=");
        if (separator <= 0)
          return yield* refuse("Headers require NAME=VALUE or --header-env NAME=ENV_NAME");
        const name = item.slice(0, separator).trim();
        if (names.has(name.toLowerCase()))
          return yield* refuse("Header names must be unique ignoring case");
        names.add(name.toLowerCase());
        const raw = item.slice(separator + 1);
        result[name] = yield* Schema.decodeUnknownResult(McpValueSchema)(
          symbolic ? { env: raw } : raw,
        ).pipe(Result.mapError(() => usageError("Invalid header reference")));
      }
    }
    return result;
  });

export const matchesInlineMcpEntry = (args: {
  readonly existing: McpServerEntry | undefined;
  readonly definition: McpConnection;
  readonly auth?: McpAuth;
}): boolean =>
  args.existing?.kind === "inline" &&
  args.existing.enabled &&
  Equal.equals(args.existing.connection, args.definition) &&
  Equal.equals(args.existing.auth, args.auth);

/** Literal inputs for a single inline connection, before workspace naming and planning. */
export interface InlineMcpDefinitionInput {
  readonly connection?: unknown;
  readonly transport?: McpConnection["transport"];
  readonly args?: ReadonlyArray<string>;
  readonly cwd?: string;
  readonly headerEnv?: ReadonlyArray<string>;
  readonly auth?: McpAuth;
  /** One literal executable token. Arguments are separate. */
  readonly command?: string;
  /** Inline remote streamable-HTTP URL. */
  readonly url?: string;
  /** `NAME` or `NAME=VALUE` inputs; a bare name becomes an environment reference. */
  readonly env: ReadonlyArray<string>;
  /** `NAME=VALUE` headers for a remote server. */
  readonly headers: ReadonlyArray<string>;
}

/** Validate bindings and transport together, preserving the first usage refusal. */
export const makeInlineMcpDefinition = (
  args: InlineMcpDefinitionInput,
): Result.Result<McpConnection, OperationRefused> =>
  Result.gen(function* () {
    const env = yield* parseInlineMcpEnv(args.env);
    const headers = yield* parseInlineMcpHeaders(args.headers, args.headerEnv);
    if (
      args.connection !== undefined &&
      (args.command !== undefined ||
        args.url !== undefined ||
        args.transport !== undefined ||
        args.cwd !== undefined ||
        (args.args?.length ?? 0) > 0 ||
        Object.keys(env).length > 0 ||
        Object.keys(headers).length > 0)
    )
      return yield* refuse(
        "--connection excludes --transport --command --url --arg --cwd --env --header --header-env",
      );
    if (args.command !== undefined && args.url !== undefined)
      return yield* refuse("Choose a command or a URL");
    if (args.command !== undefined && Object.keys(headers).length > 0)
      return yield* refuse("Headers require a remote transport");
    if (
      args.command === undefined &&
      args.connection === undefined &&
      ((args.args?.length ?? 0) > 0 || args.cwd !== undefined || Object.keys(env).length > 0)
    )
      return yield* refuse("Arguments, cwd and environment require stdio");
    const proposed =
      args.connection ??
      (args.command !== undefined
        ? {
            transport: args.transport ?? "stdio",
            command: args.command,
            args: args.args ?? [],
            env,
            ...(args.cwd === undefined
              ? {}
              : {
                  cwd: /^(?:\/|[A-Za-z]:[\\/])/u.test(args.cwd)
                    ? { base: "absolute", path: args.cwd }
                    : { base: "scope", path: args.cwd },
                }),
          }
        : { transport: args.transport ?? "streamable-http", url: args.url, headers });
    const connection = yield* Schema.decodeUnknownResult(McpConnectionSchema, {
      onExcessProperty: "error",
    })(proposed).pipe(
      Result.mapError(() =>
        usageError(
          "Invalid MCP connection: use one explicit transport, a single executable token, typed arguments and bindings",
        ),
      ),
    );
    const findings = validateMcpConnection(connection, args.auth);
    if (findings.length > 0)
      return yield* refuse(findings.map(({ message }) => message).join("; "));
    return connection;
  });
