import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { mavenDetector, mavenReader } from "./maven.js";

const mavenType = Schema.decodeUnknownSync(PackageTypeSchema)("maven");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir with specified files, run detector, clean up. */
const detectInTempDir = (
  files: ReadonlyArray<{ readonly name: string; readonly content: string }>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const file of files) {
      const filePath = path.join(tmpDir, file.name);
      const dir = path.dirname(filePath);
      yield* fs.makeDirectory(dir, { recursive: true });
      yield* fs.writeFileString(filePath, file.content);
    }
    return yield* detectIn(mavenDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("mavenDetector", () => {
  it.effect("property reference resolves version", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const pomXml = `<project>
  <properties>
    <spring.version>6.1.0</spring.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework</groupId>
      <artifactId>spring-core</artifactId>
      <version>\${spring.version}</version>
    </dependency>
  </dependencies>
</project>`;
        const result = yield* detectInTempDir([{ name: "pom.xml", content: pomXml }]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "maven",
            namespace: "org.springframework",
            name: "spring-core",
            version: "6.1.0",
          }),
        );
      }),
    ),
  );

  it.effect("extracts Groovy DSL dependency", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const gradle = `
dependencies {
    implementation 'org.springframework:spring-core:6.1.0'
}`;
        const result = yield* detectInTempDir([{ name: "build.gradle", content: gradle }]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "maven",
            namespace: "org.springframework",
            name: "spring-core",
            version: "6.1.0",
          }),
        );
      }),
    ),
  );

  it.effect("extracts Kotlin DSL dependency from build.gradle.kts", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const gradle = `
dependencies {
    implementation("org.jetbrains.kotlin:kotlin-stdlib:1.9.0")
}`;
        const result = yield* detectInTempDir([{ name: "build.gradle.kts", content: gradle }]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "maven",
            namespace: "org.jetbrains.kotlin",
            name: "kotlin-stdlib",
            version: "1.9.0",
          }),
        );
      }),
    ),
  );

  it.effect("version reference from [versions] section", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const toml = `[versions]
spring = "6.1.0"

[libraries]
spring-core = { module = "org.springframework:spring-core", version.ref = "spring" }
`;
        const result = yield* detectInTempDir([
          { name: "gradle/libs.versions.toml", content: toml },
        ]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "maven",
            namespace: "org.springframework",
            name: "spring-core",
            version: "6.1.0",
          }),
        );
      }),
    ),
  );

  it.effect("extracts root :deps Maven dependency", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const depsEdn = `{:deps {ai.agentxm.examples/tinyflags {:mvn/version "0.1.0"}}}
`;
        const result = yield* detectInTempDir([{ name: "deps.edn", content: depsEdn }]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "maven",
            namespace: "ai.agentxm.examples",
            name: "tinyflags",
            version: "0.1.0",
          }),
        );
      }),
    ),
  );
});

/**
 * Create a minimal ZIP/JAR file containing a single STORED entry.
 * This creates a valid ZIP with one entry at the specified path.
 */
const createJarWithEntry = (entryName: string, entryContent: string): Uint8Array => {
  const encoder = new TextEncoder();
  const nameBytes = encoder.encode(entryName);
  const contentBytes = encoder.encode(entryContent);

  const nameLen = nameBytes.length;
  const contentLen = contentBytes.length;

  // Calculate sizes
  const localHeaderSize = 30 + nameLen;
  const centralHeaderSize = 46 + nameLen;
  const endOfCentralSize = 22;
  const dataOffset = localHeaderSize;
  const centralDirOffset = dataOffset + contentLen;

  const totalSize = localHeaderSize + contentLen + centralHeaderSize + endOfCentralSize;
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // Local file header
  let offset = 0;
  view.setUint32(offset, 0x04034b50, true);
  offset += 4; // signature
  view.setUint16(offset, 20, true);
  offset += 2; // version needed
  view.setUint16(offset, 0, true);
  offset += 2; // flags
  view.setUint16(offset, 0, true);
  offset += 2; // compression (STORED)
  view.setUint16(offset, 0, true);
  offset += 2; // mod time
  view.setUint16(offset, 0, true);
  offset += 2; // mod date
  view.setUint32(offset, 0, true);
  offset += 4; // crc32 (skip for test)
  view.setUint32(offset, contentLen, true);
  offset += 4; // compressed size
  view.setUint32(offset, contentLen, true);
  offset += 4; // uncompressed size
  view.setUint16(offset, nameLen, true);
  offset += 2; // name length
  view.setUint16(offset, 0, true);
  offset += 2; // extra length
  bytes.set(nameBytes, offset);
  offset += nameLen;

  // File data
  bytes.set(contentBytes, offset);
  offset += contentLen;

  // Central directory entry
  view.setUint32(offset, 0x02014b50, true);
  offset += 4; // signature
  view.setUint16(offset, 20, true);
  offset += 2; // version made by
  view.setUint16(offset, 20, true);
  offset += 2; // version needed
  view.setUint16(offset, 0, true);
  offset += 2; // flags
  view.setUint16(offset, 0, true);
  offset += 2; // compression (STORED)
  view.setUint16(offset, 0, true);
  offset += 2; // mod time
  view.setUint16(offset, 0, true);
  offset += 2; // mod date
  view.setUint32(offset, 0, true);
  offset += 4; // crc32
  view.setUint32(offset, contentLen, true);
  offset += 4; // compressed size
  view.setUint32(offset, contentLen, true);
  offset += 4; // uncompressed size
  view.setUint16(offset, nameLen, true);
  offset += 2; // name length
  view.setUint16(offset, 0, true);
  offset += 2; // extra length
  view.setUint16(offset, 0, true);
  offset += 2; // comment length
  view.setUint16(offset, 0, true);
  offset += 2; // disk number
  view.setUint16(offset, 0, true);
  offset += 2; // internal attributes
  view.setUint32(offset, 0, true);
  offset += 4; // external attributes
  view.setUint32(offset, 0, true);
  offset += 4; // local header offset
  bytes.set(nameBytes, offset);
  offset += nameLen;

  // End of central directory
  view.setUint32(offset, 0x06054b50, true);
  offset += 4; // signature
  view.setUint16(offset, 0, true);
  offset += 2; // disk number
  view.setUint16(offset, 0, true);
  offset += 2; // central dir disk
  view.setUint16(offset, 1, true);
  offset += 2; // entries on disk
  view.setUint16(offset, 1, true);
  offset += 2; // total entries
  view.setUint32(offset, centralHeaderSize, true);
  offset += 4; // central dir size
  view.setUint32(offset, centralDirOffset, true);
  offset += 4; // central dir offset
  view.setUint16(offset, 0, true); // comment length

  return bytes;
};

/** Helper to set up a temp Maven repository with a JAR for reader tests. */
const readInTempM2 = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  jarContent: { readonly entryName: string; readonly entryContent: string },
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const groupId = pkgPurl.namespace ?? "";
    const artifactId = pkgPurl.name;
    const version = pkgPurl.version ?? "0.0.0";
    const groupIdPath = groupId.replace(/\./g, "/");

    const m2Dir = path.join(tmpDir, ".m2", "repository", groupIdPath, artifactId, version);
    yield* fs.makeDirectory(m2Dir, { recursive: true });

    const jarName = `${artifactId}-${version}.jar`;
    const jarBytes = createJarWithEntry(jarContent.entryName, jarContent.entryContent);
    yield* fs.writeFile(path.join(m2Dir, jarName), jarBytes);

    // Create a source file so the detector source path exists
    const sourceDir = path.join(tmpDir, "project");
    yield* fs.makeDirectory(sourceDir, { recursive: true });
    yield* fs.writeFileString(path.join(sourceDir, "pom.xml"), "<project/>");

    const detected = {
      purl: pkgPurl,
      type: mavenType,
      source: path.join(sourceDir, "pom.xml"),
    };

    // Override HOME for this test
    const origHome = process.env["HOME"];
    process.env["HOME"] = tmpDir;

    return yield* mavenReader.read(detected).pipe(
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
  }).pipe(Effect.scoped);

describe("mavenReader", () => {
  it.effect("extracts extensions from META-INF/agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({
          type: "maven",
          namespace: "com.google.guava",
          name: "guava",
          version: "32.1.0-jre",
        });
        const result = yield* readInTempM2(purl, {
          entryName: "META-INF/agent-extensions.json",
          entryContent: JSON.stringify({
            agentExtensions: [{ ref: "@google/skills/guava", versionRange: "^1.0.0" }],
          }),
        });
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@google/skills/guava", versionRange: "^1.0.0" }]);
        }
      }),
    ),
  );
});
