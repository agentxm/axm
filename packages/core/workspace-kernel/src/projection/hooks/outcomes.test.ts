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
  bindings: { audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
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
      host: { platform: "linux" },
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
      host: { platform: "linux" },
      ...base,
      configuration: { label: "", token: "secret-value" },
    });
    expect(JSON.stringify(literal)).not.toContain("secret-value");
    expect(literal).toMatchObject({
      outcome: "blocked",
      reasonCode: "hook-configuration-invalid",
      hookResolution: { canWrite: false },
      hook: { configuration: { status: "invalid" } },
    });
  });

  it("requires values for references on the selected command when configuration is known", () => {
    const source = manifest();
    const implementation = source.implementations[0];
    const binding = implementation.bindings[0];
    const base = {
      agent: agentById("claude-code"),
      manifest: {
        ...source,
        configuration: { label: { type: "string" } },
        implementations: [
          {
            ...implementation,
            bindings: [
              {
                ...binding,
                handler: { ...binding.handler, env: { LABEL: { config: "label" } } },
              },
            ],
          },
        ],
      },
      target,
      scope: "project",
      state: "projected",
      host: { platform: "linux" },
    } as const;
    expect(evaluateHookAgentOutputStatus(base).hook?.configuration.status).toBe("not-evaluated");
    expect(evaluateHookAgentOutputStatus({ ...base, configuration: {} })).toMatchObject({
      outcome: "blocked",
      hookResolution: { canWrite: false },
      hook: { configuration: { issues: [{ key: "label", code: "missing" }] } },
    });
    expect(
      evaluateHookAgentOutputStatus({ ...base, configuration: { label: "ok" } }),
    ).toMatchObject({
      outcome: "projected",
      hookResolution: { canWrite: true },
    });
  });

  it("blocks missing native implementations even when a host writer exists", () => {
    expect(
      evaluateHookAgentOutputStatus({
        host: { platform: "linux" },
        agent: agentById("codex"),
        manifest: manifest(),
        target,
        scope: "project",
        state: "projected",
      }),
    ).toMatchObject({ outcome: "blocked", reasonCode: "hook-native-implementation-unavailable" });
  });
});
