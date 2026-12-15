import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { AGENT_IDS } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { SuggestedActionSchema } from "@agentxm/registry-protocol/unstable/suggested-action";
import { buildPermissionSuggestions } from "./permission-suggestions.js";

const decodeSuggestion = Schema.decodeUnknownSync(SuggestedActionSchema);

describe("buildPermissionSuggestions", () => {
  it("suggests the Desktop allowlist at each scope without granting CLI access", () => {
    for (const scope of ["project", "user"] as const) {
      const suggestions = buildPermissionSuggestions(["cursor", "grok-cli"], scope);
      const prefix = scope === "project" ? "" : "~/";
      expect(suggestions).toEqual([
        {
          description: `Allow AXM in Grok Build Desktop by adding \`axm\` to \`${prefix}.cursor/permissions.json\``,
          url: "https://docs.grok.com/build/agents-window/reference/permissions",
        },
      ]);
    }
  });
  // Every cataloged agent and scope: a description that embeds a runnable
  // `axm` command without `cmd` fails the envelope schema `agents add` emits.
  it("produces descriptions that pass SuggestedAction validation", () => {
    for (const scope of ["project", "user"] as const) {
      for (const suggestion of buildPermissionSuggestions(AGENT_IDS, scope)) {
        expect(decodeSuggestion(suggestion)).toEqual(suggestion);
      }
    }
  });
});
