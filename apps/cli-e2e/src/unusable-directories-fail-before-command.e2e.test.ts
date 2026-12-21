import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";

import { makeDirectoryFixture, unattendedProjectSetup } from "./test-support/directory-harness.js";
import { snapshotTree } from "@agentxm/test-support";

describe("Unusable directories fail before the command runs", () => {
  it.each(["missing", "file", "restricted"])(
    "rejects a %s directory without running setup",
    async (kind) => {
      const fixture = makeDirectoryFixture();
      const target = path.join(fixture.root, "unusable");
      try {
        if (kind === "file") fs.writeFileSync(target, "file");
        if (kind === "restricted") {
          fs.mkdirSync(target);
          fs.chmodSync(target, 0o600);
        }
        const before = snapshotTree(fixture.invoking);
        const result = await fixture.run(["-C", target, ...unattendedProjectSetup]);
        expect(result.exitCode, result.stdout + result.stderr).toBe(2);
        const document: unknown = JSON.parse(result.stdout);
        expect(document).toMatchObject({ ok: false, code: "usage" });
        expect(snapshotTree(fixture.invoking)).toEqual(before);
        expect(fs.existsSync(path.join(target, "axm.json"))).toBe(false);
        if (kind === "missing") expect(fs.existsSync(target)).toBe(false);
        if (kind === "file") expect(fs.readFileSync(target, "utf8")).toBe("file");
        if (kind === "restricted") expect(fs.readdirSync(target)).toEqual([]);
      } finally {
        if (kind === "restricted" && fs.existsSync(target)) fs.chmodSync(target, 0o700);
        fixture.cleanup();
      }
    },
  );
});
