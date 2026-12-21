import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

describe("Pre-launch change policy", () => {
  it.effect("repository instructions bind every change to the clean-break policy", () =>
    Effect.sync(() => {
      // The obligation is review-enforced; its executable projection is that
      // the policy remains declared where every change is instructed from.
      const instructions = fs
        .readFileSync(path.join(repoRoot, "AGENTS.md"), "utf8")
        .replace(/\s+/g, " ");
      expect(instructions).toContain("Pre-launch backward compatibility");
      expect(instructions).toContain(
        "backward compatibility is out of scope unless the task explicitly requires it",
      );
      expect(instructions).toContain("Do not add shims");
    }),
  );
});
