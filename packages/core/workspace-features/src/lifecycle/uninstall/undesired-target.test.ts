import * as Result from "effect/Result";
import { describe, expect, it } from "@effect/vitest";

import { typedUninstallSelector } from "./undesired-target.js";

describe("typedUninstallSelector", () => {
  it("refuses a qualified name of another type", () => {
    const failure = typedUninstallSelector("rule", "@acme/skills/style").pipe(
      Result.flip,
      Result.getOrThrow,
    );
    expect(failure).toMatchObject({ _tag: "OperationRefused", category: "validation" });
  });
});
