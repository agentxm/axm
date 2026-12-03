import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { cocoapodsDetector, cocoapodsReader } from "./cocoapods.js";

const cocoapodsType = Schema.decodeUnknownSync(PackageTypeSchema)("cocoapods");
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
    return yield* detectIn(cocoapodsDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("cocoapodsDetector", () => {
  it.effect("extracts range pods from Podfile as versionless purls", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const podfile = [
          "platform :ios, '13.0'",
          "",
          "target 'MyApp' do",
          "  pod 'Alamofire', '~> 5.0'",
          "  pod 'SwiftyJSON', '~> 5.0'",
          "end",
        ].join("\n");
        const result = yield* detectInTempDir({ Podfile: podfile });
        expect(result.map((r) => r.purl)).toEqual([
          makePurl({ type: "cocoapods", name: "Alamofire" }),
          makePurl({ type: "cocoapods", name: "SwiftyJSON" }),
        ]);
      }),
    ),
  );

  it.effect("extracts dependencies from podspec", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const podspec = [
          "Pod::Spec.new do |s|",
          "  s.name         = 'MyPod'",
          "  s.version      = '1.0.0'",
          "  s.dependency 'Alamofire', '~> 5.0'",
          "  s.dependency 'SwiftyJSON'",
          "end",
        ].join("\n");
        const result = yield* detectInTempDir({ "MyPod.podspec": podspec });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("Alamofire");
        expect(names).toContain("SwiftyJSON");
      }),
    ),
  );

  it.effect("pod with subspec is identified by its root pod name", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const podfile = ["  pod 'ShareKit/Twitter'"].join("\n");
        const result = yield* detectInTempDir({ Podfile: podfile });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl.name).toBe("ShareKit");
      }),
    ),
  );

  it.effect("exact version produces a versioned purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const podfile = ["  pod 'Alamofire', '5.6.2'"].join("\n");
        const result = yield* detectInTempDir({ Podfile: podfile });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "cocoapods", name: "Alamofire", version: "5.6.2" }),
        );
      }),
    ),
  );
});

describe("cocoapodsReader", () => {
  it.effect("extracts extensions from Pods/<pod>/agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(path.join(tmpDir, "Podfile"), "# empty");
        const podDir = path.join(tmpDir, "Pods", "Alamofire");
        yield* fs.makeDirectory(podDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(podDir, "agent-extensions.json"),
          JSON.stringify({
            agentExtensions: [{ ref: "@alamofire/skills/alamofire", versionRange: "^5.0.0" }],
          }),
        );

        const result = yield* cocoapodsReader.read({
          purl: makePurl({ type: "cocoapods", name: "Alamofire" }),
          type: cocoapodsType,
          source: path.join(tmpDir, "Podfile"),
        });
        expect(result).toEqual(
          Option.some([{ ref: "@alamofire/skills/alamofire", versionRange: "^5.0.0" }]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
