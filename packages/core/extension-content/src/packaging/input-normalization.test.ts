import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { exactVersion, extensionName, handle } from "../test-helpers.js";
import {
  normalizePublishInput,
  resolveManifest,
  type ManifestIdentity,
  ArchiveGuardrailError,
  defaultReadEntry,
  parseZipCentralDirectory,
  validateArchive,
} from "../index.js";
import { buildZip, textContent } from "./test-zip-helpers.js";

const makeDeclaredIdentity = (
  overrides?: Partial<ManifestIdentity>,
): ManifestIdentity => ({
  owner: handle("@acme"),
  type: "skill",
  name: extensionName("code-review"),
  version: exactVersion("1.0.0"),
  ...overrides,
});

const knowledgeArchive = () =>
  buildZip([
    {
      fileName: "knowledge.json",
      content: textContent(
        JSON.stringify({
          owner: "@acme",
          type: "knowledge",
          name: "code-review",
          version: "1.0.0",
          format: { name: "okf", version: "0.2" },
          bundleRoot: "src",
        }),
      ),
    },
    {
      fileName: "src/index.md",
      content: textContent('---\nokf_version: "0.2"\n---\n# Review\n\n- [Review](review.md)\n'),
    },
    {
      fileName: "src/review.md",
      content: textContent(
        "---\ntype: reference\ndescription: Review guidance\ntags: [review]\n---\n# Review\n",
      ),
    },
  ]);

it.effect("resolves the requested root manifest without treating another kind as a fallback", () =>
  Effect.gen(function* () {
    const archive = yield* validateArchive(knowledgeArchive());
    const source = {
      entries: archive.entries,
      readEntry: (file: string) => archive.readEntry(file),
    };
    const resolved = yield* resolveManifest({ ...source, type: "knowledge" });
    expect(resolved.fileName).toBe("knowledge.json");
    expect(resolved.identity).toEqual(makeDeclaredIdentity({ type: "knowledge" }));
    const missing = yield* Effect.flip(resolveManifest({ ...source, type: "skill" }));
    expect(missing.code).toBe("manifest_missing");
  }),
);

describe("normalizePublishInput", () => {
  it.effect("keeps custom reader calls fresh and isolated from the owned archive", () =>
    Effect.gen(function* () {
      const bytes = knowledgeArchive();
      const admitted = yield* validateArchive(bytes);
      let indexReads = 0;
      const result = yield* normalizePublishInput({
        declaredIdentity: makeDeclaredIdentity({ type: "knowledge" }),
        archive: { content: admitted, archiveContentType: "application/zip" },
        readEntry: (copy, entry) =>
          Effect.gen(function* () {
            expect(copy).toEqual(bytes);
            const content = yield* defaultReadEntry(copy, entry);
            copy.fill(0);
            if (entry.fileName === "src/index.md" && ++indexReads === 2) {
              return yield* new ArchiveGuardrailError({
                code: "malformed_archive",
                message: "reader refused",
              });
            }
            return content;
          }),
      }).pipe(Effect.flip);
      expect(result).toMatchObject({ _tag: "FilteredPackageError", code: "content_invalid" });
      expect(indexReads).toBe(2);
      expect(admitted.copyBytes()).toEqual(bytes);
    }),
  );

  it.effect.each([
    {
      type: "rule" as const,
      manifest: { description: "Reviews code" },
      missing: "src/RULE.md",
    },
    {
      type: "knowledge" as const,
      manifest: {
        description: "Reviews code",
        format: { name: "okf", version: "0.2" },
        bundleRoot: "src",
      },
      missing: "src/index.md",
    },
  ])("rejects a filtered $type archive missing $missing", ({ type, manifest, missing }) =>
    Effect.gen(function* () {
      const manifestFile = `${type}.json`;
      const zip = buildZip([
        {
          fileName: manifestFile,
          content: textContent(
            JSON.stringify({
              owner: "@acme",
              type,
              name: "code-review",
              version: "1.0.0",
              ...manifest,
            }),
          ),
        },
      ]);
      const error = yield* Effect.flip(
        normalizePublishInput({
          declaredIdentity: makeDeclaredIdentity({ type }),
          archive: { content: zip, archiveContentType: "application/zip" },
        }),
      );

      expect(error._tag).toBe("FilteredPackageError");
      if (error._tag === "FilteredPackageError") {
        expect(error.code).toBe("required_file_missing");
        expect(error.path).toBe(missing);
      }
    }),
  );
});

describe("defaultReadEntry", () => {
  for (const size of [16_384, 65_642]) {
    it.effect(`reads all ${size} bytes of a valid deflate entry`, () =>
      Effect.gen(function* () {
        const content = Uint8Array.from({ length: size }, (_, index) => index % 251);
        const zip = buildZip([{ fileName: "content.bin", content, compressionMethod: 8 }]);
        const entries = yield* parseZipCentralDirectory(zip);
        const entry = entries[0];
        expect(entry).toBeDefined();
        if (entry === undefined) return;

        expect(yield* defaultReadEntry(zip, entry)).toEqual(content);
      }),
    );
  }

  it.effect("rejects expansion one byte beyond the declared size", () =>
    Effect.gen(function* () {
      const zip = buildZip([
        { fileName: "content.bin", content: new Uint8Array(17), compressionMethod: 8 },
      ]);
      const entries = yield* parseZipCentralDirectory(zip);
      const entry = entries[0];
      expect(entry).toBeDefined();
      if (entry === undefined) return;

      const result = yield* defaultReadEntry(zip, { ...entry, uncompressedSize: 16 }).pipe(
        Effect.flip,
      );
      expect(result.code).toBe("decompression_limit_exceeded");
    }),
  );

  it.effect("rejects a deflate entry that inflates beyond its declared size (zip bomb)", () =>
    Effect.gen(function* () {
      // 1 MiB of zeros deflates to a few bytes; the central directory declares a
      // tiny uncompressed size so guardrail checks pass, but the stream expands.
      const big = new Uint8Array(1024 * 1024);
      const zip = buildZip([{ fileName: "bomb.bin", content: big, compressionMethod: 8 }]);
      const entries = yield* parseZipCentralDirectory(zip);
      const first = entries[0];
      expect(first).toBeDefined();
      if (first === undefined) return;

      const lyingEntry = { ...first, uncompressedSize: 16 };
      const result = yield* defaultReadEntry(zip, lyingEntry).pipe(Effect.flip);

      expect(result._tag).toBe("ArchiveGuardrailError");
      expect(result.code).toBe("decompression_limit_exceeded");
    }),
  );
});
