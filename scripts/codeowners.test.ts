/**
 * Specification files are the requirements authority, so every authored
 * `*.spec.md` routes to maintainer review wherever it lives.
 *
 * Supersedes the retired specification identity
 * `system/process/changes-land-through-reviewed-pull-requests`
 * (see `specs/axm.system.spec.md`). Trusted maintainers
 * integrate main through the local gate without a required pull request;
 * what the repository declares is this ownership routing, which governs
 * pull-request review.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

const MAINTAINER = "@craigsmitham";

const codeownerRules = (): ReadonlyArray<{
  readonly pattern: string;
  readonly owners: ReadonlyArray<string>;
}> =>
  fs
    .readFileSync(path.join(repoRoot, ".github", "CODEOWNERS"), "utf8")
    .split("\n")
    .map((line) => line.split("#")[0]?.trim() ?? "")
    .filter((line) => line.length > 0)
    .map((line) => {
      const [pattern, ...owners] = line.split(/\s+/u);
      return { pattern: pattern ?? "", owners };
    });

describe("specification code ownership", () => {
  it("routes every authored specification file to the maintainer", () => {
    const anySpec = codeownerRules().find((rule) => rule.pattern === "**/*.spec.md");
    expect(anySpec, "CODEOWNERS must route **/*.spec.md").toBeDefined();
    expect(anySpec?.owners).toContain(MAINTAINER);
  });
});
