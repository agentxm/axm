import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { dockerDetector, dockerReader } from "./docker.js";

const dockerType = Schema.decodeUnknownSync(PackageTypeSchema)("docker");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(dockerDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("dockerDetector", () => {
  it.effect("organization-scoped image", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const result = yield* detectInTempDir({
          Dockerfile: "FROM library/nginx:1.25",
        });
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "docker",
            namespace: "library",
            name: "nginx",
            version: "1.25",
          }),
        );
      }),
    ),
  );

  it.effect("images from docker-compose.yml", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const compose = [
          "version: '3'",
          "services:",
          "  redis:",
          "    image: redis:7",
          "  db:",
          "    image: postgres:15",
        ].join("\n");
        const result = yield* detectInTempDir({ "docker-compose.yml": compose });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("redis");
        expect(names).toContain("postgres");
      }),
    ),
  );
});

describe("dockerReader", () => {
  it.effect("extracts extensions from annotation file", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(path.join(tmpDir, "Dockerfile"), "FROM scratch");
        const annotationsDir = path.join(tmpDir, ".axm-docker-annotations");
        yield* fs.makeDirectory(annotationsDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(annotationsDir, "nginx_alpine.json"),
          JSON.stringify({
            "org.agentextensions.recommendations": JSON.stringify([
              { ref: "@nginx/skills/nginx", versionRange: "^1.0.0" },
            ]),
          }),
        );

        const result = yield* dockerReader.read({
          purl: makePurl({ type: "docker", name: "nginx", version: "alpine" }),
          type: dockerType,
          source: path.join(tmpDir, "Dockerfile"),
        });
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@nginx/skills/nginx", versionRange: "^1.0.0" }]);
        }
      }).pipe(Effect.scoped),
    ),
  );
});
