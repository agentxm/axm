import { describe, expect, it } from "vitest";
import { acceptsScriptExecutable, selectReleaseChecksum } from "./script-verification.js";

describe("script release verification", () => {
  const hash = "a".repeat(64);
  const name = "axm-linux-x64";

  it("selects one checksum only from a wholly valid manifest", () => {
    expect(selectReleaseChecksum(`${hash}  ${name}\n`, name)).toEqual({
      valid: true,
      sha256Hex: hash,
    });
    expect(selectReleaseChecksum(`${hash}  ${name}\nmalformed\n`, name).valid).toBe(false);
  });

  it("requires a successful exit before accepting a download that reports the selected version", () => {
    expect(acceptsScriptExecutable({ exitCode: 0, reportedVersion: "2.0.0" }, "2.0.0")).toBe(true);
    expect(acceptsScriptExecutable({ exitCode: 1, reportedVersion: "2.0.0" }, "2.0.0")).toBe(false);
  });
});
