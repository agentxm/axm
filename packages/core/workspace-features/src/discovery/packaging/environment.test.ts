import { withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { nugetReader } from "./nuget.js";

const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

describe("package recommendation configuration", () => {
  it.effect("uses the injected package root", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const probes: string[] = [];
      yield* nugetReader
        .read({
          type: nugetReader.type,
          purl: makePurl({ type: "nuget", name: "Example", version: "1.0.0" }),
          source: "/project/packages.config",
        })
        .pipe(
          Effect.provide(
            Layer.mergeAll(
              Layer.succeed(FileSystem.FileSystem, {
                ...fs,
                readFileString: (path: string) =>
                  Effect.sync(() => {
                    probes.push(path);
                    return "{}";
                  }),
              }),
              ConfigProvider.layer(
                ConfigProvider.fromEnv({ env: { NUGET_PACKAGES: "/injected/packages" } }),
              ),
            ),
          ),
        );
      expect(probes).toEqual(["/injected/packages/example/1.0.0/agent-extensions.json"]);
    }).pipe(withPackagingContext),
  );
});
