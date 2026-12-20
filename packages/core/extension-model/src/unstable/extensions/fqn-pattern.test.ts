import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { extensionName, handle } from "../test-helpers.js";
import { matchesReleaseAgeExcludePattern, ReleaseAgeExcludePatternSchema } from "./fqn-pattern.js";

const decode = Schema.decodeUnknownSync(ReleaseAgeExcludePatternSchema);

describe("matchesReleaseAgeExcludePattern", () => {
  it("grants no exception to a different extension of the same owner and type", () => {
    const skill = {
      owner: handle("@acme"),
      type: "skill",
      name: extensionName("code-review"),
    } as const;
    expect(matchesReleaseAgeExcludePattern(decode("@acme/skills/other"), skill)).toBe(false);
  });
});
