/**
 * The publish failure vocabulary: how a run's failures aggregate into one,
 * and whether the publish document reports a cause as retryable.
 */

import { describe, expect, it } from "vitest";

import { RegistryProblem, RegistryRequestFailed } from "@agentxm/registry-client";

import { aggregatePublishFailure, publishCause } from "./failure.js";

describe("aggregatePublishFailure", () => {
  it("preserves auth classification when every publish fails auth", () => {
    const failure = aggregatePublishFailure(2, [
      new RegistryRequestFailed({ category: "auth", detail: "Invalid or expired token." }),
      new RegistryRequestFailed({ category: "auth", detail: "Invalid or expired token." }),
    ]);

    expect(failure.category).toBe("auth");
  });
});

describe("publishCause", () => {
  it("projects an exhausted timeout as a retryable publish cause", () => {
    const cause = publishCause(
      new RegistryProblem({
        category: "timeout",
        detail: "Transient Registry failure",
        metadata: {
          requestPolicy: {
            retryable: true,
            attemptCount: 1,
            maxAttempts: 1,
            exhausted: true,
            stoppedBy: "deadline",
            replaySafety: "mutation",
          },
        },
        cause: new Error("upstream"),
      }),
    );

    expect(cause).toMatchObject({ code: "timeout", retryable: true, attemptsExhausted: true });
  });
});
