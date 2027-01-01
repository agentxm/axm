import { describe, expect, it } from "vitest";

import { collectSensitiveStrings, redactCredentialText, redactCredentialValue } from "./index.js";

describe("credentials in diagnostic text", () => {
  it.each([
    {
      location: "an echoed bearer header",
      text: "rejected Authorization: Bearer axm_ses_live_abc123",
      expected: "rejected Authorization: [REDACTED] [REDACTED]",
    },
    {
      location: "a token exchange",
      text: "grant_type=exchange&subject_token=plain-identity-token",
      expected: "grant_type=exchange&subject_token=[REDACTED]",
    },
    {
      location: "a URL password and query parameter",
      text: "fetch https://runner:fixture-password@example.test/path?key=fixture-key&page=2",
      expected: "fetch https://runner:[REDACTED]@example.test/path?key=[REDACTED]&page=2",
    },
  ])("redacts $location and preserves the surrounding context", ({ text, expected }) => {
    expect(redactCredentialText(text)).toBe(expected);
  });

  it("removes each exact copy of a token from a separate diagnostic", () => {
    const secrets = collectSensitiveStrings({ subject_token: "plain-identity-token" });
    expect(secrets).toEqual(["plain-identity-token"]);
    expect(
      redactCredentialText("plain-identity-token rejected, retry plain-identity-token", {
        secrets,
      }),
    ).toBe("[REDACTED] rejected, retry [REDACTED]");
  });
});

describe("credentials in structured evidence", () => {
  it("redacts earlier echoes of nested secrets, including lists under mixed-case keys", () => {
    const evidence = {
      detail: "could not use fixture-alpha or fixture-beta",
      attempts: [{ "API-Key": ["fixture-alpha", "fixture-beta", "fixture-alpha"] }],
      count: 3,
      cached: false,
    };
    expect([...collectSensitiveStrings(evidence)].sort()).toEqual([
      "fixture-alpha",
      "fixture-beta",
    ]);
    expect(redactCredentialValue(evidence)).toEqual({
      detail: "could not use [REDACTED] or [REDACTED]",
      attempts: [{ "API-Key": ["[REDACTED]", "[REDACTED]", "[REDACTED]"] }],
      count: 3,
      cached: false,
    });
    expect(evidence.attempts[0]?.["API-Key"][0]).toBe("fixture-alpha");
  });

  it("cuts circular references while preserving the other fields", () => {
    const value: { self?: unknown; name: string } = { name: "loop" };
    value.self = value;
    expect(redactCredentialValue(value)).toEqual({ name: "loop", self: "[Circular]" });
  });
});
