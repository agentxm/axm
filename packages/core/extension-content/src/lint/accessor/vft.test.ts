/**
 * Unit tests for the VFT-backed `ExtensionFileAccessor`.
 *
 * Covers bounds enforcement: `..` segments and absolute paths (posix and
 * Windows drive letters) are rejected as escapes from the accessor root.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { makeVftFileAccessor, type VFTNode } from "./vft.js";

const makeTree = (files: Readonly<Record<string, string>>): VFTNode => {
  const map = new Map<string, Uint8Array>();
  const encoder = new TextEncoder();
  for (const [key, value] of Object.entries(files)) {
    map.set(key, encoder.encode(value));
  }
  return {
    hasFile: (p) => map.has(p),
    getFile: (p) => map.get(p),
  };
};

describe("makeVftFileAccessor", () => {
  it.effect("readBytes fails with path-escape for `..` segments", () =>
    Effect.gen(function* () {
      const accessor = makeVftFileAccessor(makeTree({ "SKILL.md": "x" }));
      const result = yield* accessor.readBytes("../etc/passwd").pipe(Effect.flip);
      expect(result.reason).toBe("path-escape");
    }),
  );

  it.effect("readBytes fails with path-escape for absolute paths", () =>
    Effect.gen(function* () {
      const accessor = makeVftFileAccessor(makeTree({ "SKILL.md": "x" }));
      const posix = yield* accessor.readBytes("/etc/passwd").pipe(Effect.flip);
      expect(posix.reason).toBe("path-escape");
      const win = yield* accessor.readBytes("C:/Windows/foo").pipe(Effect.flip);
      expect(win.reason).toBe("path-escape");
    }),
  );
});
