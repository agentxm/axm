import { describe, expect, it } from "vitest";

import {
  collectSensitiveStrings,
  redactCredentialText,
  redactCredentialValue,
} from "./credential-redaction.js";

describe("redactCredentialText", () => {
  it("redacts a bearer credential quoted back in a problem detail", () => {
    expect(redactCredentialText("rejected Authorization: Bearer axm_ses_live_abc123")).toBe(
      "rejected Authorization: [REDACTED] [REDACTED]",
    );
  });

  it("redacts the identity token a token exchange presents", () => {
    expect(redactCredentialText("grant_type=exchange&subject_token=plain-identity-token")).toBe(
      "grant_type=exchange&subject_token=[REDACTED]",
    );
    expect(collectSensitiveStrings({ subject_token: "plain-identity-token" })).toEqual([
      "plain-identity-token",
    ]);
  });
});

describe("redactCredentialValue", () => {
  it("cuts circular references instead of recursing", () => {
    const value: { self?: unknown; name: string } = { name: "loop" };
    value.self = value;
    expect(redactCredentialValue(value)).toEqual({ name: "loop", self: "[Circular]" });
  });
});
