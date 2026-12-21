import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

const snapshotPath = fileURLToPath(new URL("../specs/registry-openapi.json", import.meta.url));
const digestPath = fileURLToPath(new URL("../specs/registry-openapi.sha256", import.meta.url));

describe("The Registry contract snapshot", () => {
  it.effect("is stored in canonical form", () =>
    Effect.sync(() => {
      const text = fs.readFileSync(snapshotPath, "utf8");
      const document: unknown = JSON.parse(text);
      expect(text).toBe(`${JSON.stringify(document, undefined, 2)}\n`);
    }),
  );

  it.effect("hashes to the recorded digest", () =>
    Effect.sync(() => {
      const recorded = fs.readFileSync(digestPath, "utf8");
      expect(recorded).toMatch(/^[0-9a-f]{64}\n$/);
      const digest = createHash("sha256").update(fs.readFileSync(snapshotPath)).digest("hex");
      expect(digest).toBe(recorded.trim());
    }),
  );
});
