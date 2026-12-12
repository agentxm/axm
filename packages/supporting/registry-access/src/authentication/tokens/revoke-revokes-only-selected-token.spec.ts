import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";

import { RegistryAccessFailed } from "../errors.js";
import {
  authCredentialFile,
  authFailureCategory,
  makeAuthPorts,
  authSelectedRegistry,
} from "../test-support/test-helpers.js";
import { revokeToken } from "../tokens.js";

export const specification = defineSpecification({
  requirement: "cli/token/revoke/revokes-only-selected-token",
  title: "Token revocation names the selected credential",
  statement:
    "When token revoke is requested, AXM shall request deletion of the selected token identifier once, without asking the signed-in person for further verification, and report success only after the Registry accepts deletion.",
  class: "functional",
  role: "experience",
  goals: ["machine-automation", "actionable-diagnostics"],
  methods: ["example"],
  derivedFrom: ["packages/supporting/registry-access/src/authentication/tokens.ts"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Token revocation", () => {
  for (const accepted of [true, false]) {
    it.effect(accepted ? "accepted deletion" : "refused deletion", () => {
      const requests: Array<unknown> = [];
      const { layer, presenterState, deviceInteractionState } = makeAuthPorts({
        credentials: authCredentialFile,
        auth: {
          deleteToken: (_endpoint, id) =>
            Effect.gen(function* () {
              requests.push({ id });
              if (!accepted)
                return yield* new RegistryAccessFailed({
                  category: "auth",
                  detail: "Fixture refusal",
                });
            }),
        },
      });
      return Effect.gen(function* () {
        const operation = revokeToken("selected-token", authSelectedRegistry);
        if (accepted) {
          expect(yield* operation).toEqual({ tokenId: "selected-token" });
        } else {
          expect(authFailureCategory(yield* operation.pipe(Effect.flip))).toBe("auth");
        }
        expect(requests).toEqual([{ id: "selected-token" }]);
        // Taking authority away is not one of the operations that may ask a
        // signed-in person for more.
        expect(presenterState.handoffs).toEqual([]);
        expect(deviceInteractionState.openBrowserCalls).toEqual([]);
      }).pipe(Effect.provide(layer));
    });
  }
});
