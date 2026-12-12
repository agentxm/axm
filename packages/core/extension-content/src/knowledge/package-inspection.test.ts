import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  describeKnowledgePackage,
  inspectKnowledgeBundle,
  inspectKnowledgePackage,
  inspectKnowledgePackageWithManifest,
  readKnowledgePackageManifest,
} from "./index.js";

layer(NodeServices.layer, { excludeTestServices: true })("Knowledge package inspection", (it) => {
  it.effect("reusing a manifest or a body preserves the same package diagnostics", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const manifestText = JSON.stringify({
        owner: "@acme",
        type: "knowledge",
        name: "review",
        version: "1.0.0",
        format: { name: "okf", version: "0.2" },
        bundleRoot: "src",
      });
      const { sourceRoot, manifest } = yield* readKnowledgePackageManifest(root, { manifestText });
      expect(sourceRoot).toBe(path.join(root, "src"));
      yield* fs.makeDirectory(sourceRoot);
      yield* fs.writeFileString(
        path.join(sourceRoot, "index.md"),
        '---\nokf_version: "0.2"\n---\n# Review\n',
      );
      const body = yield* inspectKnowledgeBundle(sourceRoot);
      const described = describeKnowledgePackage(sourceRoot, manifest, body);
      expect(described.inspection.diagnostics).toEqual([
        expect.objectContaining({ code: "missing-manifest-description" }),
        ...body.diagnostics,
      ]);
      expect(yield* inspectKnowledgePackageWithManifest(root, manifest)).toEqual(described);
      yield* fs.writeFileString(path.join(root, "knowledge.json"), manifestText);
      expect(yield* inspectKnowledgePackage(root)).toEqual(described);
    }).pipe(Effect.scoped),
  );
});
