import type { McpServerManifest } from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import {
  validateMcpConnection,
  type McpAuth,
  type McpBinding,
  type McpConnection,
  type McpDistribution,
} from "./connection.js";
import {
  mcpRunner,
  mcpDistributionDestination,
  selectMcpDistribution,
  type McpDistributionSelection,
} from "./distribution.js";
import { resolveMcpInputs, substituteMcpVariables } from "./inputs.js";

export type McpInvocationResolution =
  | {
      readonly _tag: "resolved";
      readonly connection: McpConnection;
      readonly distribution: McpDistribution;
      readonly runtimeArtifactPinned: boolean;
      readonly warnings: ReadonlyArray<string>;
    }
  | { readonly _tag: "blocked"; readonly reason: string; readonly missing: ReadonlyArray<string> };

/** Describe a selector by where to copy its values from. Endpoints, launcher
 * arguments and binding values never belong in a selection diagnostic. */
const selectionRepair = (
  name: string,
  selection: Extract<McpDistributionSelection, { readonly _tag: "blocked" }>,
) => {
  const field = `mcpServers.${name}.distribution`;
  const { candidates, code } = selection;
  if (candidates.length === 0) {
    return `Add a package to server.packages or an endpoint to server.remotes in mcp.json before setting ${field} in axm.json.`;
  }
  const problem =
    code === "missing-distribution"
      ? "Selected distribution no longer matches the manifest."
      : code === "ambiguous-selection"
        ? "Multiple distributions match. Make the selectors distinct in mcp.json."
        : "No distribution selected.";
  let remote = 0;
  let pkg = 0;
  const choices = candidates.map((candidate) => {
    const source =
      candidate.kind === "remote" ? `server.remotes[${remote++}]` : `server.packages[${pkg++}]`;
    const selector = candidate.selector;
    const fields =
      selector.kind === "remote"
        ? { kind: selector.kind, transport: selector.transport, url: `<copy ${source}.url>` }
        : {
            kind: selector.kind,
            registryType: selector.registryType,
            transport: selector.transport,
            identifier: `<copy ${source}.identifier>`,
            ...(candidate.kind === "package" && candidate.package.registryBaseUrl !== undefined
              ? { registryBaseUrl: `<copy ${source}.registryBaseUrl>` }
              : {}),
            ...(candidate.kind === "package" && candidate.package.runtimeHint !== undefined
              ? { runtimeHint: `<copy ${source}.runtimeHint>` }
              : {}),
            ...(selector.url === undefined ? {} : { url: `<copy ${source}.transport.url>` }),
          };
    return `${source} (${mcpDistributionDestination(candidate)}) ${JSON.stringify(fields)}`;
  });
  return `${problem} Set ${field} in axm.json using one selection from mcp.json. ${choices.join(" or ")}`;
};

/** Selection and input binding happen once, independently of agent membership or order. */
export const resolveMcpInvocation = (args: {
  readonly manifest: McpServerManifest;
  readonly connectionName?: string;
  readonly distribution?: McpDistribution | undefined;
  readonly bindings?: ReadonlyArray<McpBinding> | undefined;
  readonly auth?: McpAuth | undefined;
}): McpInvocationResolution => {
  const selected = selectMcpDistribution({ manifest: args.manifest, selector: args.distribution });
  if (selected._tag === "blocked")
    return {
      _tag: "blocked",
      reason:
        args.connectionName === undefined
          ? selected.reason
          : selectionRepair(args.connectionName, selected),
      missing: [],
    };
  const { candidate } = selected;
  const inputs = resolveMcpInputs(candidate, args.bindings ?? []);
  if (inputs.findings.length > 0)
    return {
      _tag: "blocked",
      reason: inputs.findings.map(({ inputId, message }) => `${inputId}: ${message}`).join("; "),
      missing: inputs.findings
        .filter(({ code }) => code === "missing-binding")
        .map(({ inputId }) => inputId),
    };
  let connection: McpConnection;
  let runtimeArtifactPinned = false;
  if (candidate.kind === "remote") {
    connection = {
      transport: candidate.remote.type,
      url: substituteMcpVariables(candidate.remote.url, inputs.urlVariables),
      headers: inputs.headers,
    };
  } else {
    const runner = mcpRunner(candidate.package);
    if (runner._tag === "unsupported")
      return { _tag: "blocked", reason: runner.reason, missing: [] };
    runtimeArtifactPinned = runner.runtimeArtifactPinned;
    connection = {
      transport: "stdio",
      command: runner.command,
      args: [
        ...runner.beforeRuntime,
        ...inputs.runtimeArguments,
        ...(candidate.package.registryType === "oci"
          ? Object.keys(inputs.environment).flatMap((name) => ["-e", name])
          : []),
        ...runner.afterRuntime,
        ...(inputs.packageArguments.length === 0 ? [] : runner.beforeArguments),
        ...inputs.packageArguments,
      ],
      env: inputs.environment,
    };
  }
  const findings = validateMcpConnection(connection, args.auth);
  if (findings.length > 0)
    return {
      _tag: "blocked",
      reason: findings.map(({ message }) => message).join("; "),
      missing: [],
    };
  return {
    _tag: "resolved",
    connection,
    distribution: candidate.selector,
    runtimeArtifactPinned,
    warnings: [
      ...(candidate.kind === "package" && !runtimeArtifactPinned
        ? ["Runtime artifact is not immutably pinned by the accepted source"]
        : []),
      ...inputs.unverified.map(
        (id) => `${id}: native environment value and constraints are unverified`,
      ),
    ],
  };
};
