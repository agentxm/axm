import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";

import { makeDirectoryFixture, unattendedProjectSetup } from "./test-support/directory-harness.js";
import { snapshotTree } from "@agentxm/test-support";

describe("Commands use the selected working directory", () => {
  it("keeps typed inspection recovery in the selected directory, including nested check results", async () => {
    const fixture = makeDirectoryFixture();
    try {
      const selected = path.join(fixture.selected, "project with spaces");
      fs.mkdirSync(selected);
      const setup = await fixture.run(["-C", selected, ...unattendedProjectSetup]);
      expect(setup.exitCode, setup.stderr).toBe(0);
      const followup = `axm skills list --directory '${selected}'`;
      const missing = { requests: [expect.objectContaining({ navigation: [followup] })] };
      for (const route of ["show", "check"]) {
        const result = await fixture.run(["-C", selected, "skills", route, "absent", "--json"]);
        expect(result.exitCode).not.toBe(0);
        expect(JSON.parse(result.stdout)).toMatchObject({
          result: route === "show" ? missing : { selection: missing, inspection: missing },
        });
      }
    } finally {
      fixture.cleanup();
    }
  });

  it("discovers dependencies from the selected directory without setup", async () => {
    const fixture = makeDirectoryFixture();
    try {
      fs.writeFileSync(
        path.join(fixture.selected, "package.json"),
        JSON.stringify({ dependencies: { react: "18.2.0" } }),
      );
      const installed = path.join(fixture.selected, "node_modules/react");
      fs.mkdirSync(installed, { recursive: true });
      fs.writeFileSync(
        path.join(installed, "package.json"),
        JSON.stringify({ name: "react", version: "18.2.0" }),
      );
      const before = snapshotTree(fixture.invoking);
      const result = await fixture.run(["-C", fixture.selected, "discover", "--json"]);
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
      const output: unknown = JSON.parse(result.stdout);
      expect(output).toMatchObject({ ok: true, result: { totalDetected: 1, count: 0 } });
      expect(snapshotTree(fixture.invoking)).toEqual(before);
      expect(fs.existsSync(path.join(fixture.selected, "axm.json"))).toBe(false);
    } finally {
      fixture.cleanup();
    }
  });

  it.each(["default", "long", "short", "symlink"])(
    "selects the %s directory without changing another workspace",
    async (form) => {
      const fixture = makeDirectoryFixture();
      try {
        fs.writeFileSync(path.join(fixture.invoking, "NOTES.md"), "invoking workspace\n");
        const before = snapshotTree(fixture.invoking);
        const alias = path.join(fixture.root, "alias");
        if (form === "symlink") fs.symlinkSync(fixture.selected, alias, "dir");
        const flags =
          form === "default"
            ? []
            : [
                form === "long" ? "--directory" : "-C",
                form === "symlink" ? alias : fixture.selected,
              ];
        const result = await fixture.run([...flags, ...unattendedProjectSetup]);
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        const expected = form === "default" ? fixture.invoking : fixture.selected;
        expect(fs.existsSync(path.join(expected, "axm.json"))).toBe(true);
        if (form !== "default") expect(snapshotTree(fixture.invoking)).toEqual(before);
        else expect(snapshotTree(fixture.selected)).toEqual({});
      } finally {
        fixture.cleanup();
      }
    },
  );
});
