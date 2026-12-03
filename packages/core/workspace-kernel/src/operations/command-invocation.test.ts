import { describe, expect, it } from "@effect/vitest";
import {
  credentialFreeLocatorRecoveryValue,
  publicRecoveryValue,
  recoveryOption,
  recoveryPositional,
  recoverySwitch,
  renderCommandInvocation,
} from "./command-invocation.js";

describe("safe invocation rendering", () => {
  it("preserves policy-neutral switches and quotes each argument", () => {
    expect(
      renderCommandInvocation(
        {
          command: ["sync"],
          arguments: [
            recoveryPositional(publicRecoveryValue("O'Reilly guidance")),
            recoverySwitch("--preview", true),
            recoverySwitch("--yes", true),
            recoveryOption("--scope", publicRecoveryValue("user")),
          ],
        },
        "posix",
      ),
    ).toBe("axm sync --preview --yes --scope user 'O'\"'\"'Reilly guidance'");
  });

  it("quotes PowerShell apostrophes without changing argument boundaries", () => {
    expect(
      renderCommandInvocation(
        {
          command: ["setup"],
          arguments: [recoveryOption("--instructions", publicRecoveryValue("team's rules.md"))],
        },
        "powershell",
      ),
    ).toBe("axm setup --instructions 'team''s rules.md'");
  });

  it("classifies credential-bearing locators as protected without retaining their value", () => {
    expect(credentialFreeLocatorRecoveryValue("https://secret@example.com/source")).toEqual({
      _tag: "Protected",
    });
    expect(
      credentialFreeLocatorRecoveryValue("https://example.com/source?access_token=secret"),
    ).toEqual({ _tag: "Protected" });
  });
});
