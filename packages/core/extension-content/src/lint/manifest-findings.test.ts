import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  composePath,
  describeSchemaDocument,
  issuesToFindings,
  makeManifestEnvelopeRules,
  makeManifestJsonParseFailure,
  makePlatformFileAccessor,
  manifestJsonParseFailureToFinding,
  orderedEnvelopeRules,
  type ExtensionFileAccessor,
} from "./index.js";

const manifestSchema = Schema.Struct({ name: Schema.String, version: Schema.String });
const file = "skill.json";

it("keeps syntax and field errors relative until the caller supplies the display root", () => {
  const rule = "skill/manifest-schema-valid";
  const syntax = manifestJsonParseFailureToFinding(
    rule,
    "error",
    file,
    makeManifestJsonParseFailure(file),
  );
  expect(syntax.message).toContain("invalid JSON");
  expect(composePath("review", syntax.location)).toBe("./review/skill.json");
  const invalid = Schema.decodeUnknownResult(manifestSchema)({ name: 1 }, { errors: "all" }).pipe(
    Result.flip,
    Result.getOrThrow,
  );
  const findings = issuesToFindings(rule, "error", file, invalid.issue);
  expect(findings).toHaveLength(2);
  const label = describeSchemaDocument("review/skill.json");
  expect(label).toBe("Skill manifest");
  for (const finding of findings) {
    expect(finding.ruleId).toBe(rule);
    expect(finding.message).toContain(label);
    expect(composePath("other", finding.location)).toBe("./other/skill.json");
  }
});

layer(NodeServices.layer, { excludeTestServices: true })("Manifest rule catalogs", (it) => {
  it.effect("checks the selected extension's manifest before checking its fields", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const files = makePlatformFileAccessor({ fs, path }, root);
      const rules = makeManifestEnvelopeRules({
        namespace: "skill",
        manifestFile: file,
        schema: manifestSchema,
        manifestJson: (context: {
          readonly files: ExtensionFileAccessor;
          readonly manifest: unknown;
        }) => context.manifest,
        presentDescription: "Require a manifest.",
        presentMissingMessage: "Missing skill.json",
        schemaDescription: "Validate the skill manifest.",
      });
      const catalog = orderedEnvelopeRules(rules);
      expect(catalog.map((rule) => rule.id)).toEqual([
        "skill/manifest-present",
        "skill/manifest-schema-valid",
        "skill/manifest-keys-recognized",
        "skill/standalone-declaration-valid",
        "skill/recommended-packs-valid",
      ]);
      const missing = yield* Effect.forEach(catalog, (rule) =>
        rule.check({ files, manifest: undefined }),
      );
      expect(missing.flat().map((finding) => finding.ruleId)).toEqual(["skill/manifest-present"]);
      const manifest = { name: "review", version: "1.0.0", extra: true };
      yield* fs.writeFileString(path.join(root, file), JSON.stringify(manifest));
      const present = yield* Effect.forEach(catalog, (rule) => rule.check({ files, manifest }));
      expect(present.flat().map((finding) => finding.ruleId)).toEqual([
        "skill/manifest-keys-recognized",
      ]);
      expect(yield* files.exists("../skill.json")).toBe(false);
      expect((yield* Effect.flip(files.readBytes("../skill.json"))).reason).toBe("path-escape");
    }).pipe(Effect.scoped),
  );
});
