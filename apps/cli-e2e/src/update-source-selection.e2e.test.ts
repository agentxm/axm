import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { withGitFixture } from "./test-support/git-fixture.js";
import { runCli } from "./utils.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/update/selects-configured-sources",
    "cli/list/assesses-advertised-git-revisions",
    "cli/install/retains-all-native-kinds-from-git",
  ],
  boundary: "process",
  rationale:
    "Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.",
});

it("limits preview and reinstall to the selected Git package and ref", async () => {
  const consumer = createTempDir();
  const packages = [
    { path: "one", name: "primary" },
    { path: "two", name: "sibling" },
  ];
  let fetches = 0;
  const run = async (args: string[]) => {
    const result = await runCli(args, { cwd: consumer.path });
    expect(result.exitCode, result.stderr + result.stdout).toBe(0);
    return result.stdout;
  };
  const documents = () =>
    ["axm.json", "axm.lock"].map((file) => fs.readFileSync(path.join(consumer.path, file), "utf8"));
  try {
    await withGitFixture(
      "@test",
      () => {
        fetches++;
      },
      async (url) => {
        await run(["init", "--yes", "--scope", "project", "--agent", "claude-code"]);
        for (const entry of packages) {
          await run([
            "install",
            url + "#axm:path=" + entry.path + "&ref=main",
            "--skill",
            entry.name,
          ]);
        }
        expect(fetches).toBeGreaterThan(0);
        const before = documents();
        const beforeListing = fetches;
        const currency: unknown = JSON.parse(await run(["list", "--outdated", "--json"]));
        expect(currency).toMatchObject({ result: { items: [], coverage: { unknown: 0 } } });
        expect(fetches - beforeListing).toBe(1);
        expect(documents()).toEqual(before);
        // The accepted main snapshot must not answer an install at another ref.
        const missing = await runCli(
          [
            "install",
            url + "#axm:path=one&ref=missing",
            "--skill",
            "primary",
            "--preview",
            "--json",
          ],
          { cwd: consumer.path },
        );
        expect(missing.exitCode, missing.stdout).not.toBe(0);
        expect(documents()).toEqual(before);
        const update = async (suffix: string, mode: string[]) => {
          const stdout = await run([
            "skills",
            "update",
            "--source",
            url + suffix,
            "--reinstall",
            "--json",
            ...mode,
          ]);
          const document: unknown = JSON.parse(stdout);
          return document;
        };
        const baseline = fetches;
        for (const mode of [["--preview"], []]) {
          for (const suffix of ["#axm:path=one&ref=other", "#axm:path=absent&ref=main"]) {
            expect(await update(suffix, mode)).toMatchObject({
              outcome: "no-op",
              result: { units: [] },
            });
          }
        }
        expect(fetches).toBe(baseline);
        expect(documents()).toEqual(before);
        for (const mode of [["--preview"], []]) {
          expect(await update("#axm:path=one&ref=main", mode)).toMatchObject({
            result: { units: [{ id: "skill:primary" }] },
          });
          expect(documents()).toEqual(before);
        }
      },
      packages,
    );
  } finally {
    consumer.cleanup();
  }
});
