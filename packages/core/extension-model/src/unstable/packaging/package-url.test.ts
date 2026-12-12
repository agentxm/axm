import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { PackageUrlSchema, formatPackageDisplay } from "./package-url.js";

describe("PackageUrlSchema", () => {
  const decode = Schema.decodeUnknownResult(PackageUrlSchema);
  const encode = Schema.encodeResult(PackageUrlSchema);

  it("decodes a scoped npm package", () => {
    const result = decode("pkg:npm/%40angular/core@17.0.0");

    expect(Result.isSuccess(result)).toBe(true);
    if (Result.isSuccess(result)) {
      expect(result.success.type).toBe("npm");
      expect(result.success.namespace).toBe("@angular");
      expect(result.success.name).toBe("core");
      expect(result.success.version).toBe("17.0.0");
      expect(formatPackageDisplay(result.success)).toBe("core (npm)");
    }
  });

  it("round-trips a scoped npm package", () => {
    const input = "pkg:npm/%40effect/platform@1.0.0";
    const decoded = decode(input);

    expect(Result.isSuccess(decoded)).toBe(true);
    if (Result.isSuccess(decoded)) {
      const encoded = encode(decoded.success);
      expect(Result.isSuccess(encoded)).toBe(true);
      if (Result.isSuccess(encoded)) {
        // Re-decode to verify structural equivalence
        const reDecoded = decode(encoded.success);
        expect(Result.isSuccess(reDecoded)).toBe(true);
        if (Result.isSuccess(reDecoded)) {
          expect(reDecoded.success).toEqual(decoded.success);
        }
      }
    }
  });

  it("preserves qualifiers and subpath through decode and re-encode", () => {
    const input = "pkg:npm/react@18.2.0?extra=data#sub/path";
    const decoded = decode(input);

    expect(Result.isSuccess(decoded)).toBe(true);
    if (Result.isSuccess(decoded)) {
      expect(decoded.success).toEqual({
        type: "npm",
        name: "react",
        version: "18.2.0",
        qualifiers: { extra: "data" },
        subpath: "sub/path",
      });

      const encoded = encode(decoded.success);
      expect(Result.isSuccess(encoded)).toBe(true);
      if (Result.isSuccess(encoded)) {
        expect(encoded.success).toBe(input);
      }
    }
  });
});
