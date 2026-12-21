import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { probeFlag } from "../../test-support/parser-probe.js";

describe("MCP installation options", () => {
  it.effect.each(["--bind", "--bind-env", "--distribution", "--native-oauth", "--as"])(
    "%s is registered only on the MCP route",
    (flag) =>
      Effect.gen(function* () {
        expect(yield* probeFlag(["install"], flag)).toBe("unrecognized");
        expect(yield* probeFlag(["mcps", "install"], flag)).toBe("accepted");
      }),
  );
  it.effect("keeps the canonical source selector", () =>
    Effect.gen(function* () {
      expect(yield* probeFlag(["install"], "--mcp-server")).toBe("accepted");
    }),
  );
});
