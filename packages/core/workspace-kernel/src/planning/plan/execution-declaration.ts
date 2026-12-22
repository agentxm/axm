/**
 * Reviewer-facing descriptions of a hook's or MCP server's execution
 * declaration, shared by exposure review and withdrawal so a withdrawal
 * describes what review accepted. Pure: callers own every read and failure.
 */
import { platform } from "node:os";
import { redactCredentialText } from "@agentxm/host-primitives";
import { isConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { resolveHookImplementation } from "@agentxm/extension-model/unstable/hooks/resolution";
import type { McpServerManifest } from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import {
  describeMcpAuthentication,
  selectMcpDistribution,
  type McpAuth,
  type McpConnection,
  type McpDistribution,
} from "../../agent-adapters/index.js";

/** Visit decoded declarations only. Environment references remain symbolic. */
export const secretReferences = (value: unknown): string[] => {
  if (typeof value !== "object" || value === null) return [];
  if (Array.isArray(value)) return value.flatMap(secretReferences);
  return Object.entries(value).flatMap(([key, child]) =>
    key === "env" && typeof child === "string" ? [child] : secretReferences(child),
  );
};

const destination = (value: unknown): string => {
  if (typeof value !== "string") return "symbolic endpoint";
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return redactCredentialText(url.href);
  } catch {
    return "endpoint unavailable";
  }
};

/** The source an execution declaration comes from, without credentials. */
export const describeExecutionSource = (ref: ExtensionRef): string =>
  ref.refType === "package"
    ? ref.snapshot.purl + " " + ref.source.path
    : ref.refType === "registry"
      ? `${ref.source.location.href} ${ref.owner}/${ref.name}@${ref.version}`
      : ref.refType === "git-hosted"
        ? `Git ${destination(ref.source.url.href)}@${ref.gitCommitSha}`
        : ref.refType === "http"
          ? `HTTPS ${destination(ref.source.url.href)}`
          : "local external package";

/** Binding lines and handler input requests of the implementations `targets` select. */
export const describeHookBindings = (
  manifest: Parameters<typeof resolveHookImplementation>[0],
  targets: ReadonlyArray<string>,
  scope: Parameters<typeof resolveHookImplementation>[2]["scope"],
): { details: string[]; references: string[] } => {
  const details: string[] = [];
  const references: string[] = [];
  for (const agent of targets) {
    if (!isConfigurableAgentId(agent)) continue;
    const selection = resolveHookImplementation(manifest, agent, {
      scope,
      platform: platform(),
    });
    if (!selection.canWrite) continue;
    for (const { id, behavior, event } of selection.bindings) {
      details.push(
        `${agent} ${selection.implementation.id}/${id} requires ${behavior.event} (${behavior.effects.join(", ") || "observe"}), ${behavior.coverage} coverage, ${behavior.onFailure} on failure. Native authority: ${event.effects.join(", ") || "observe"}. ${event.limitations.join(" ")}`,
      );
    }
    details.push(...selection.conditions);
    for (const binding of selection.implementation.bindings) {
      details.push(
        `${agent}: ${binding.event}${binding.matcher === undefined ? "" : " matching " + binding.matcher}, ${binding.handler.runtime} ${binding.handler.entrypoint}`,
      );
      references.push(...secretReferences(binding.handler));
    }
  }
  return { details, references };
};

/** A header or variable named "env" can itself carry a literal. Only visit its values. */
export const mcpInputReferences = (connection: McpConnection): string[] =>
  secretReferences(
    connection.transport === "stdio"
      ? [...(connection.args ?? []), ...Object.values(connection.env ?? {})]
      : [connection.url, ...Object.values(connection.headers ?? {})],
  );

/** Connection and package lines and input requests of a resolved MCP invocation. */
export const describeMcpConnection = (
  connection: McpConnection,
  auth: McpAuth | undefined,
  source?: { readonly manifest: McpServerManifest; readonly selector: McpDistribution },
): { details: string[]; references: string[] } => {
  const details: string[] = [];
  details.push(
    connection.transport === "stdio"
      ? `stdio: ${redactCredentialText(connection.command)}`
      : `${connection.transport}: ${destination(connection.url)}`,
  );
  if (source !== undefined) {
    details.push(
      `Server: ${redactCredentialText(source.manifest.server.name)}@${source.manifest.server.version}`,
    );
  }
  const distribution = source === undefined ? undefined : selectMcpDistribution(source);
  if (distribution?._tag === "selected" && distribution.candidate.kind === "package") {
    const pkg = distribution.candidate.package;
    details.push(
      `${pkg.registryType}: ${redactCredentialText(pkg.identifier)}${pkg.version === undefined ? " (version unspecified)" : `@${pkg.version}`}`,
    );
  }
  details.push(`Authentication: ${describeMcpAuthentication(connection, auth)}`);
  return { details, references: mcpInputReferences(connection) };
};
