import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { AGENT_IDS } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { SuggestedActionSchema } from "@agentxm/registry-protocol/unstable/suggested-action";
import { buildPermissionSuggestions } from "./permission-suggestions.js";

const decodeSuggestion = Schema.decodeUnknownSync(SuggestedActionSchema);

describe("buildPermissionSuggestions", () => {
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
