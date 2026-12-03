import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { ProjectionDigestSchema } from "../workspace-state/index.js";
import { projectionIsCurrent } from "./generation.js";

describe("projection currency", () => {
  it("treats a recorded current generation as stale once its output is absent", () => {
    const gen = ProjectionDigestSchema.make(`sha256:${"a".repeat(64)}`);
    const output = ProjectionDigestSchema.make(`sha256:${"c".repeat(64)}`);
    expect(
      projectionIsCurrent(Option.some({ row: { gen, output }, stale: false }), gen, false),
    ).toBe(false);
  });
});
