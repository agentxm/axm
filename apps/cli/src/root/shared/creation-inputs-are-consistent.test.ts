import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { captureHelpDoc } from "../../test-support/command-tree-test-helpers.js";
import { probeFlag } from "../../test-support/parser-probe.js";

describe("Creation inputs", () => {
  it.effect.each(["skills", "mcps", "subagents", "hooks", "rules", "knowledge", "packs"])(
    "%s offers the shared optional description and only rules offers title",
    (type) =>
      Effect.gen(function* () {
        const doc = yield* captureHelpDoc([type, "new"]);
        const summaries = doc.flags.filter((flag) => flag.name === "description");
        expect(summaries).toHaveLength(1);
        expect(summaries[0]).toMatchObject({ type: "string", required: false });
        expect(Option.getOrUndefined(summaries[0]?.description ?? Option.none())).toBe(
          "Short registry-facing summary shown in listings and search results",
        );
        expect(yield* probeFlag([type, "new"], "--title")).toBe(
          type === "rules" ? "accepted" : "unrecognized",
        );
      }),
  );
});
