import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";
import { copyExtensionDirectory } from "./copy-directory.js";

describe("copyExtensionDirectory", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "copy-skill-")));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.effect("dereferences symlinked directories", () =>
    Effect.gen(function* () {
      const realSource = path.join(tmpDir, "real-source");
      const src = path.join(tmpDir, "src-link");
      const dest = path.join(tmpDir, "dest");

      fs.mkdirSync(realSource);
      fs.writeFileSync(path.join(realSource, "SKILL.md"), "# Linked Skill");
      fs.mkdirSync(path.join(realSource, "lib"));
      fs.writeFileSync(path.join(realSource, "lib", "helper.md"), "helper");
      fs.symlinkSync(realSource, src, "dir");

      yield* copyExtensionDirectory(src, dest);

      expect(fs.lstatSync(dest).isSymbolicLink()).toBe(false);
      expect(fs.readFileSync(path.join(dest, "SKILL.md"), "utf-8")).toBe("# Linked Skill");
      expect(fs.readFileSync(path.join(dest, "lib", "helper.md"), "utf-8")).toBe("helper");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
