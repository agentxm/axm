import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Result from "effect/Result";

import {
  readBundledSkillSource,
  validateBundledAxmSkillContract,
} from "./bundled-axm-skill-contract.js";

it("rejects a bundled skill whose release stamp does not match the manifest", () => {
  const skillMd = `---
name: axm
description: AXM test skill.
metadata:
  axm.sh/cli-version: "1.2.2"
  axm.sh/cli-version-range: "1.2.2"
---

# AXM
`;
  const result = validateBundledAxmSkillContract("1.2.3", skillMd);
  expect(Result.isFailure(result) && result.failure.message).toContain("skill-release-mismatch");
});

it.effect(
  "bundles binary support files unchanged and rejects invalid UTF-8 in the instruction file",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "SKILL.md");
      const bytes = new Uint8Array([255, 0, 128]);
      yield* fs.makeDirectory(path.join(root, "assets"));
      yield* fs.writeFile(path.join(root, "assets", "example.bin"), bytes);
      yield* fs.writeFile(file, bytes);
      const invalid = yield* Effect.result(readBundledSkillSource(root));
      expect(Result.isFailure(invalid) && invalid.failure.message).toContain("encoding");
      yield* fs.writeFileString(file, "Example");
      const bundle = yield* readBundledSkillSource(root);
      expect(bundle.sourceFiles).toEqual([
        { path: "assets/example.bin", base64: "/wCA" },
        { path: "SKILL.md", base64: "RXhhbXBsZQ==" },
      ]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
