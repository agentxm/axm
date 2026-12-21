import * as fs from "node:fs";
import { describe, expect, it } from "@effect/vitest";

import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeMalformedWorkspaceState } from "./test-support/malformed-workspace-fixture.js";
import { snapshotTree } from "@agentxm/test-support";

const manifest: unknown = JSON.parse(
  fs.readFileSync(new URL("../../cli/package.json", import.meta.url), "utf8"),
);
if (
  typeof manifest !== "object" ||
  manifest === null ||
  !("version" in manifest) ||
  typeof manifest.version !== "string"
) {
  throw new Error("The CLI package must identify its release version");
}
const expectedVersion = manifest.version;

describe("CLI release identity", () => {
  // Malformed populated state subsumes absent state: the version flag neither
  // reads nor writes workspace state in either case.
  it.each([
    { label: "human", flags: ["--version"], machine: false },
    { label: "machine after version", flags: ["--version", "--json"], machine: true },
    { label: "machine before version", flags: ["--json", "--version"], machine: true },
  ])(
    "$label identifies the running release with malformed populated workspace state",
    async ({ flags, machine }) => {
      const fixture = makeDirectoryFixture();
      try {
        writeMalformedWorkspaceState(fixture.invoking, fixture.home);
        const before = snapshotTree(fixture.root);
        const result = await fixture.run(flags);
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        expect(result.stderr).toBe("");
        if (machine) {
          const document: unknown = JSON.parse(result.stdout);
          expect(document).toEqual({ type: "version", name: "axm", version: expectedVersion });
        } else {
          expect(result.stdout.trim()).toBe(expectedVersion);
        }
        expect(snapshotTree(fixture.root)).toEqual(before);
      } finally {
        fixture.cleanup();
      }
    },
  );
});
