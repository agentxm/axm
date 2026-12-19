import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { AGENT_IDS } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { SuggestedActionSchema } from "@agentxm/registry-protocol/unstable/suggested-action";
import { buildPermissionSuggestions } from "./permission-suggestions.js";

const decodeSuggestion = Schema.decodeUnknownSync(SuggestedActionSchema);

describe("buildPermissionSuggestions", () => {
  it("produces suggestions that pass SuggestedAction validation", () => {
    for (const scope of ["project", "user"] as const) {
      for (const suggestion of buildPermissionSuggestions(AGENT_IDS, scope)) {
        expect(decodeSuggestion(suggestion)).toEqual(suggestion);
      }
    }
  });

  // The permission rule is display text, never a `cmd`, so an example that
  // names `axm` is shown like any other.
  it("names the permission rule to add, including one that mentions axm", () => {
    expect(buildPermissionSuggestions(["opencode"], "project")[0]?.description).toContain(
      "by adding `axm *` to `",
    );
  });
});
