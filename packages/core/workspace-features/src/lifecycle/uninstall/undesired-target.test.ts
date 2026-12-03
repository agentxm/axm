import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { typedUninstallSelector } from "./undesired-target.js";

describe("typedUninstallSelector", () => {
  it.effect("refuses a qualified name of another type", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(typedUninstallSelector("rule", "@acme/skills/style"));
      expect(failure).toMatchObject({ _tag: "OperationRefused", category: "validation" });
    }),
  );
});
