import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Predicate from "effect/Predicate";
import {
  McpConnectionSchema,
  validateMcpConnection,
} from "@agentxm/workspace-kernel/agent-adapters";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import type { AdvisoryFinding, AdvisoryRule } from "@agentxm/extension-content/lint";
import { settingsDisplayPath } from "@agentxm/workspace-kernel/workspace-state";
import { EMPTY_ADVISORY_FINDINGS } from "./helpers/empty.js";

const RULE_ID = "workspace/mcps-no-secret-literal";

const findingFor = (serverName: string, field: string, settingsPath: string): AdvisoryFinding => ({
  kind: "advisory",
  ruleId: RULE_ID,
  severity: "warning",
  message:
    `MCP connection '${serverName}' stores a secret-looking literal in ${field}. ` +
    'Use a structured {"env":"VAR"} reference so axm.json does not contain the secret.',
  location: { file: settingsPath },
});

export const mcpServerNoSecretLiteralRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description: "MCP connection settings use env references instead of secret literals.",
  kind: "advisory",
  severity: "warning",
  check: (context) =>
    Effect.gen(function* () {
      const json = yield* Effect.result(context.workspace.state.settingsJson);
      if (Result.isFailure(json) || Option.isNone(json.success)) return EMPTY_ADVISORY_FINDINGS;
      const settings = json.success.value;
      if (!Predicate.isObject(settings)) return EMPTY_ADVISORY_FINDINGS;
      const mcpServers = settings["mcpServers"];
      if (!Predicate.isObject(mcpServers)) return EMPTY_ADVISORY_FINDINGS;
      return Object.entries(mcpServers).flatMap(([serverName, entry]) => {
        if (context.selectsSubject?.("mcp-server", serverName) === false) return [];
        if (!Predicate.isObject(entry)) return [];
        const decoded = Schema.decodeUnknownResult(McpConnectionSchema)(entry["connection"]);
        if (Result.isFailure(decoded)) return [];
        return validateMcpConnection(decoded.success)
          .filter((finding) => finding.code === "literal-credential")
          .map((finding) =>
            findingFor(
              serverName,
              `connection.${finding.path.join(".")}`,
              settingsDisplayPath(context.subject.scope),
            ),
          );
      });
    }),
};
