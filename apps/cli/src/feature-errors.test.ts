/**
 * Envelope projection for the Registry access family. The kernel renders every
 * access failure once; this file pins the machine-facing envelope the CLI
 * projects from that rendering where no specification observes it.
 */

import { describe, expect, it } from "vitest";

import {
  SignedOut,
  AuthTokenPolicyRequired,
  DeviceAuthorizationPending,
} from "@agentxm/registry-access/authentication";

import { failureToAppError } from "./app-error/conversions.js";

describe("registry-access envelope projection", () => {
  it("renders the signed-out envelope as blocked on a person", () => {
    const error = failureToAppError(
      new SignedOut({
        registryUrl: "https://registry.agentxm.ai",
        message: "You are not signed in.",
      }),
    );
    expect(error.code).toBe("auth_required");
    expect(error.blockedOn).toBe("human");
  });

  it("renders the ambient-token-policy envelope", () => {
    const error = failureToAppError(
      new AuthTokenPolicyRequired({ registryUrl: "https://registry.agentxm.ai" }),
    );
    expect(error.code).toBe("auth_required");
    expect(error.detail).toBe("No authentication token is available.");
    expect(error.blockedOn).toBe("human");
    expect(error.suggestions).toEqual([
      {
        description:
          "Set AXM_TOKEN_FILE (preferred) or AXM_TOKEN for non-interactive authentication.",
      },
      {
        description: "Create a personal access token in AgentXM.ai.",
        url: "https://agentxm.ai/u/settings/tokens",
      },
    ]);
  });

  it("renders the pending-human timeout envelope with the full open-url action", () => {
    const error = failureToAppError(
      new DeviceAuthorizationPending({
        registryUrl: "https://registry.example.test",
        intervalSeconds: 2,
        waitEnded: { _tag: "Elapsed", seconds: 30 },
        minutesLeft: 4,
        verificationUri: "https://agentxm.ai/device",
        verificationUriComplete: "https://agentxm.ai/device?user_code=ABCD-1234",
        userCode: "ABCD-1234",
        expiresAt: "2026-08-10T16:05:00.000Z",
        resume:
          "axm login --registry https://registry.example.test --device-code --wait-for-human 300 --json",
      }),
    );
    expect(error.code).toBe("timeout");
    expect(error.status).toBe("pending-human");
    expect(error.retryable).toBe(true);
    expect(error.blockedOn).toBe("human");
    expect(error.action).toEqual({
      kind: "open-url",
      purpose: "login",
      registryUrl: "https://registry.example.test",
      requestRef: "https://agentxm.ai/device?user_code=ABCD-1234",
      intervalSeconds: 2,
      url: "https://agentxm.ai/device?user_code=ABCD-1234",
      fallbackUrl: "https://agentxm.ai/device",
      code: "ABCD-1234",
      expiresAt: "2026-08-10T16:05:00.000Z",
      resume:
        "axm login --registry https://registry.example.test --device-code --wait-for-human 300 --json",
    });
  });
});
