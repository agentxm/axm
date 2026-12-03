import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { zigDetector, zigReader } from "./zig.js";

const zigType = Schema.decodeUnknownSync(PackageTypeSchema)("zig");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write build.zig.zon, run detector, clean up. */
const detectInTempDir = (buildZigZon: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "build.zig.zon"), buildZigZon);
    return yield* detectIn(zigDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("zigDetector", () => {
  describe("dependencies extracted from build.zig.zon", () => {
    it.effect("extracts dependency names from .dependencies field", () =>
      withPackagingContext(
        Effect.gen(function* () {
          const zon = `.{
    .name = "my-project",
    .version = "0.1.0",
    .dependencies = .{
        .zap = .{
            .url = "https://github.com/zigzap/zap/archive/v0.1.0.tar.gz",
            .hash = "1234567890abcdef",
        },
        .mach = .{
            .url = "https://github.com/hexops/mach/archive/v0.2.0.tar.gz",
            .hash = "abcdef1234567890",
        },
    },
}`;
          const result = yield* detectInTempDir(zon);
          expect(result).toHaveLength(2);
          const names = result.map((r) => r.purl.name);
          expect(names).toContain("zap");
          expect(names).toContain("mach");
        }),
      ),
    );
  });

  describe("quoted dependency names", () => {
    it.effect("handles @-quoted dependency names", () =>
      withPackagingContext(
        Effect.gen(function* () {
          const zon = `.{
    .dependencies = .{
        .@"zig-network" = .{
            .url = "https://github.com/...",
            .hash = "abc123",
        },
    },
}`;
          const result = yield* detectInTempDir(zon);
          expect(result).toHaveLength(1);
          expect(result[0]?.purl).toEqual(makePurl({ type: "zig", name: "zig-network" }));
        }),
      ),
    );
  });
});

// ──────────────────────────────────────────────────────────────────
// Zig Reader tests
// ──────────────────────────────────────────────────────────────────

describe("zigReader", () => {
  it.effect("extracts extensions from agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();

        const hashDir = path.join(tmpDir, ".cache", "zig", "p", "abc123def456");
        yield* fs.makeDirectory(hashDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(hashDir, "agent-extensions.json"),
          JSON.stringify({
            agentExtensions: [{ ref: "@zig/skills/zap", versionRange: "^1.0.0" }],
          }),
        );

        const sourceDir = path.join(tmpDir, "project");
        yield* fs.makeDirectory(sourceDir, { recursive: true });
        yield* fs.writeFileString(path.join(sourceDir, "build.zig.zon"), ".{}");

        // Override HOME for this test to redirect ~/.cache/zig
        const origHome = process.env["HOME"];
        process.env["HOME"] = tmpDir;

        const result = yield* zigReader
          .read({
            purl: makePurl({ type: "zig", name: "zap" }),
            type: zigType,
            source: path.join(sourceDir, "build.zig.zon"),
          })
          .pipe(
            Effect.ensuring(
              Effect.sync(() => {
                if (origHome === undefined) {
                  delete process.env["HOME"];
                } else {
                  process.env["HOME"] = origHome;
                }
              }),
            ),
          );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@zig/skills/zap", versionRange: "^1.0.0" }]);
        }
      }).pipe(Effect.scoped),
    ),
  );
});
