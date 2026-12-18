import { describe, expect, it } from "vitest";
import { AGENTS, type Agent } from "@agentxm/extension-model/unstable/agent-capabilities";
import {
  decodeExtensionNameSync,
  decodeHandleSync,
} from "@agentxm/extension-model/unstable/extensions";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import type { HookManifest } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import { evaluateHookAgentOutputStatus } from "./outcomes.js";

const agentById = (id: string): Agent => {
  const agent = AGENTS.find((candidate) => candidate.id === id);
  if (agent === undefined) throw new Error(`Missing test agent ${id}`);
  return agent;
};

const manifest = (): HookManifest => ({
  owner: decodeHandleSync("@acme"),
  type: "hook",
  name: decodeExtensionNameSync("audit"),
  version: decodeVersionSync("1.0.0"),
  implementations: [
    {
      id: "claude",
      protocol: "claude-code",
      bindings: [
        {
          id: "audit",
          event: "PreToolUse",
          handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
        },
      ],
    },
  ],
});
const target = { nativePath: ".claude/settings.json" };

describe("evaluateHookAgentOutputStatus", () => {
  it("never exposes secret configuration references or values", () => {
    const configuredManifest: HookManifest = {
      ...manifest(),
      configuration: {
        label: { type: "string", default: "publisher", allowEmpty: true },
        token: { type: "string", secret: true, required: true },
      },
    };
    const base = {
      agent: agentById("claude-code"),
      manifest: configuredManifest,
      target,
      scope: "project",
      state: "current",
    } as const;
    const outcome = evaluateHookAgentOutputStatus({
      ...base,
      configuration: { token: { env: "PRIVATE_TOKEN_REFERENCE" } },
    });
    expect(outcome.hook?.configuration.fields).toContainEqual({
      key: "token",
      source: "consumer",
      value: null,
      redacted: true,
    });
    expect(JSON.stringify(outcome)).not.toContain("PRIVATE_TOKEN_REFERENCE");
    const literal = evaluateHookAgentOutputStatus({
      ...base,
      configuration: { label: "", token: "secret-value" },
    });
    expect(JSON.stringify(literal)).not.toContain("secret-value");
  });

  it("blocks missing native implementations even when a host writer exists", () => {
    expect(
      evaluateHookAgentOutputStatus({
        agent: agentById("codex"),
        manifest: manifest(),
        target,
        scope: "project",
        state: "projected",
      }),
    ).toMatchObject({ outcome: "blocked", reasonCode: "hook-native-implementation-unavailable" });
  });
});
