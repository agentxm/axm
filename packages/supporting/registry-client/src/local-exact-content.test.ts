import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as HttpClient from "effect/http/HttpClient";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { makeRegistryClientFactory } from "./registry-client-factory.js";
import { exactVersion, extensionName, handle, versionRange } from "./test-helpers.js";

it.effect("admits file Registry items independently without HTTP or credential lookup", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-local-admission-" });
    const bytes = new Uint8Array([1, 2, 3]);
    const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
    for (const name of ["first", "second"]) {
      const dir = path.join(root, "extensions", "@acme", "skills", name);
      yield* fs.makeDirectory(dir, { recursive: true });
      yield* fs.writeFile(path.join(dir, "1.0.0.zip"), bytes);
      yield* fs.writeFileString(
        path.join(dir, "index.json"),
        JSON.stringify({
          owner: "@acme",
          type: "skill",
          name,
          publisherBindingId: "publisher",
          archival: null,
          deprecation: null,
          versions: [{ version: "1.0.0", published: "2026-11-13T12:00:00Z", integrity }],
        }),
      );
    }
    const factory = yield* makeRegistryClientFactory({
      fileSystem: fs,
      path,
      httpClient: HttpClient.make(() => Effect.die("Unexpected HTTP request")),
      authorization: {
        observedCredential: () => Effect.succeed("unknown" as const),
        currentContext: () => Effect.die("Unexpected credential context lookup"),
        authorize: () => {
          throw new Error("Unexpected credential lookup");
        },
      },
    });
    const client = yield* factory.forEndpoint(decodeRegistryEndpointSync(pathToFileURL(root).href));
    const args = ["first", "second"].map((name) => ({
      owner: handle("@acme"),
      type: "skill" as const,
      name: extensionName(name),
      exact: { version: exactVersion("1.0.0"), integrity, publisherBindingId: "publisher" },
    }));
    expect((yield* client.validateExtensionAccessBatch(args)).every(Result.isSuccess)).toBe(true);
    yield* client.withAccessibleContent(args, (content) =>
      Effect.gen(function* () {
        yield* fs.writeFile(
          path.join(root, "extensions", "@acme", "skills", "first", "1.0.0.zip"),
          new Uint8Array([4]),
        );
        const reads = yield* Effect.forEach(args, (item) => Effect.result(content.read(item)));
        expect(reads.map(Result.isSuccess)).toEqual([false, true]);
        const denied = reads[0];
        expect(denied !== undefined && Result.isFailure(denied) && denied.failure.category).toBe(
          "conflict",
        );
      }),
    );
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

describe("file Registry single-item content reads", () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

  const fixture = Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-local-exact-read-" });
    const dir = path.join(root, "extensions", "@acme", "skills", "single");
    yield* fs.makeDirectory(dir, { recursive: true });
    yield* fs.writeFile(path.join(dir, "1.0.0.zip"), bytes);
    yield* fs.writeFileString(
      path.join(dir, "index.json"),
      JSON.stringify({
        owner: "@acme",
        type: "skill",
        name: "single",
        publisherBindingId: "publisher",
        archival: null,
        deprecation: null,
        versions: [{ version: "1.0.0", published: "2026-11-13T12:00:00Z", integrity }],
      }),
    );
    const factory = yield* makeRegistryClientFactory({
      fileSystem: fs,
      path,
      httpClient: HttpClient.make(() => Effect.die("Unexpected HTTP request")),
      authorization: {
        observedCredential: () => Effect.succeed("unknown" as const),
        currentContext: () => Effect.die("Unexpected credential context lookup"),
        authorize: () => {
          throw new Error("Unexpected credential lookup");
        },
      },
    });
    const client = yield* factory.forEndpoint(decodeRegistryEndpointSync(pathToFileURL(root).href));
    return { client, dir };
  });
  const exact = {
    owner: handle("@acme"),
    type: "skill" as const,
    name: extensionName("single"),
    exact: { version: exactVersion("1.0.0"), integrity, publisherBindingId: "publisher" },
  };

  it.effect(
    "a selected range and an exact local request each open one archive and refuse changed bytes",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const opens: string[] = [];
        const counted = FileSystem.make({
          ...host,
          open: (file, options) =>
            Effect.suspend(() => {
              if (file.endsWith(".zip")) opens.push(file);
              return host.open(file, options);
            }),
        });
        const { client, dir } = yield* Effect.provideService(
          fixture,
          FileSystem.FileSystem,
          counted,
        );
        const file = (yield* Path.Path).join(dir, "1.0.0.zip");
        const byRange = {
          owner: exact.owner,
          type: exact.type,
          name: exact.name,
          version: Option.some(versionRange("^1.0.0")),
        };
        for (const selection of [exact, byRange]) {
          yield* host.writeFile(file, bytes);
          opens.length = 0;
          expect((yield* client.getExtensionArchive(selection)).archive).toEqual(bytes);
          expect(opens).toEqual([file]);
          yield* host.writeFile(file, new Uint8Array([4]));
          expect(yield* client.getExtensionArchive(selection).pipe(Effect.flip)).toMatchObject({
            category: "conflict",
          });
          expect(opens).toEqual([file, file]);
        }
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a missing, tampered or reassigned archive as admission does", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { client, dir } = yield* fixture;
      const archivePath = path.join(dir, "1.0.0.zip");
      const read = (args: typeof exact) => client.getExtensionArchive(args).pipe(Effect.flip);

      expect(
        yield* read({ ...exact, exact: { ...exact.exact, publisherBindingId: "other" } }),
      ).toMatchObject({ category: "conflict" });
      yield* fs.writeFile(archivePath, new Uint8Array([4]));
      expect(yield* read(exact)).toMatchObject({ category: "conflict" });
      yield* fs.remove(archivePath);
      expect(yield* read(exact)).toMatchObject({ category: "not_found" });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
