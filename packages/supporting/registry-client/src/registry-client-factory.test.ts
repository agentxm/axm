import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import {
  decodeExtensionNameSync,
  decodeHandleSync,
} from "@agentxm/extension-model/unstable/extensions";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import {
  PUBLICATION_SET_CONTRACT,
  archiveSha256Hex,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";
import type { ExtensionIndex } from "@agentxm/registry-protocol/unstable/registry/schema";
import { exactVersion } from "./test-helpers.js";

import {
  RegistryClientFactory,
  RegistryClientFactoryLive,
  makeRegistryClientFactory,
} from "./registry-client-factory.js";
import { passThroughRegistryAuthorization } from "./testing.js";
import {
  RegistryAuthorityContext,
  RegistryHttpClient,
  RegistryRequestAuthorization,
} from "./registry-transport.js";

const fileEndpoint = (directory: string) =>
  decodeRegistryEndpointSync(pathToFileURL(directory).href);

const recorded = (status = 200, headers: Record<string, string> = {}) => {
  const requests: Array<{ readonly url: string; readonly authorization: string | undefined }> = [];
  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      requests.push({ url: request.url, authorization: request.headers["authorization"] });
      return HttpClientResponse.fromWeb(
        request,
        new Response(status >= 300 && status < 400 ? null : "{}", { status, headers }),
      );
    }),
  );
  return { requests, client };
};

/** Like the real authorization, it supplies a credential and never replaces one. */
const presentingToken = Layer.succeed(RegistryRequestAuthorization, {
  currentContext: () =>
    Effect.succeed(new RegistryAuthorityContext({ id: "presenting-test-token", generation: 0 })),
  authorize: (_endpoint, client) =>
    client.pipe(
      HttpClient.mapRequest((request) =>
        request.headers["authorization"] === undefined
          ? HttpClientRequest.bearerToken(request, "synthetic-token")
          : request,
      ),
    ),
});

const factoryLayer = (client: HttpClient.HttpClient) =>
  Layer.provide(
    RegistryClientFactoryLive,
    Layer.mergeAll(NodeServices.layer, Layer.succeed(RegistryHttpClient, client), presentingToken),
  );

describe("RegistryClientFactory", () => {
  it.effect("names the directory a percent-encoded file: URL decodes to", () => {
    const root = mkdtempSync(nodePath.join(tmpdir(), "axm-registry-factory-"));
    const namedRoot = nodePath.join(root, "my registry");
    mkdirSync(nodePath.join(namedRoot, "extensions", "@acme"), { recursive: true });
    return Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const client = yield* factory.forEndpoint(fileEndpoint(namedRoot));
      expect((yield* client.ownerExists(decodeHandleSync("@acme"))).exists).toBe(true);
      const index = yield* client.getExtensionIndex({
        owner: decodeHandleSync("@acme"),
        type: "skill",
        name: decodeExtensionNameSync("absent"),
      });
      expect(Option.isNone(index)).toBe(true);
    }).pipe(
      Effect.provide(factoryLayer(recorded().client)),
      Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true }))),
    );
  });

  it.effect("presents the credential only at the Registry origin", () => {
    const transport = recorded();
    const endpoint = decodeRegistryEndpointSync("https://registry.example.test/");
    return Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const { httpClient } = yield* factory.wire(endpoint, { operation: "Reading identity" });
      yield* httpClient.get("https://registry.example.test/v1/me");
      const elsewhere = yield* httpClient
        .get("https://elsewhere.example.test/v1/me")
        .pipe(Effect.flip);
      expect(elsewhere.reason._tag).toBe("TransportError");
      expect(transport.requests).toEqual([
        { url: "https://registry.example.test/v1/me", authorization: "Bearer synthetic-token" },
      ]);
    }).pipe(Effect.provide(factoryLayer(transport.client)));
  });

  it.effect("refuses a credential the caller set when it is addressed to another origin", () => {
    const transport = recorded();
    const endpoint = decodeRegistryEndpointSync("https://registry.example.test");
    return Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const { httpClient } = yield* factory.wire(endpoint, {
        operation: "Reading the signed-in identity",
      });
      const refused = yield* httpClient
        .execute(
          HttpClientRequest.get("https://elsewhere.example.test/v1/me").pipe(
            HttpClientRequest.bearerToken("just-issued-token"),
          ),
        )
        .pipe(Effect.flip);
      expect(refused.reason._tag).toBe("TransportError");
      // A caller-named credential stays as the caller set it at its own origin.
      yield* httpClient.execute(
        HttpClientRequest.get("https://registry.example.test/v1/me").pipe(
          HttpClientRequest.bearerToken("just-issued-token"),
        ),
      );
      expect(transport.requests).toEqual([
        { url: "https://registry.example.test/v1/me", authorization: "Bearer just-issued-token" },
      ]);
    }).pipe(Effect.provide(factoryLayer(transport.client)));
  });

  it.effect("refuses a redirect instead of following it", () => {
    const transport = recorded(302, { location: "https://elsewhere.example.test/v1/me" });
    const endpoint = decodeRegistryEndpointSync("https://registry.example.test");
    return Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const { httpClient } = yield* factory.wire(endpoint, { operation: "Reading identity" });
      const refused = yield* httpClient
        .get("https://registry.example.test/v1/me")
        .pipe(Effect.flip);
      expect(refused.reason._tag).toBe("TransportError");
      expect(transport.requests).toHaveLength(1);
    }).pipe(Effect.provide(factoryLayer(transport.client)));
  });
});

describe("file Registry publication preview inside a read phase", () => {
  const skill = {
    owner: decodeHandleSync("@test"),
    type: "skill" as const,
    name: decodeExtensionNameSync("my-skill"),
  };
  const skillIndex: ExtensionIndex = {
    ...skill,
    publisherBindingId: "hbnd_test",
    archival: null,
    deprecation: null,
    visibility: "private",
    versions: [
      {
        version: exactVersion("1.0.0"),
        published: DateTime.makeUnsafe("2025-01-01T00:00:00Z"),
        integrity: "sha512-AAAA==",
        packages: [],
      },
    ],
  };
  const archive = new Uint8Array([1, 2, 3]);
  const skillPublication = {
    contract: PUBLICATION_SET_CONTRACT,
    candidates: [
      {
        target: { ...skill, version: exactVersion("2.0.0") },
        participation: "publish" as const,
        archiveSha256Hex: archiveSha256Hex(archive),
        visibility: { intent: null, request: null },
      },
    ],
  };
  const fixture = Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
    const skillDir = path.join(root, "extensions", "@test", "skills", "my-skill");
    yield* fs.makeDirectory(skillDir, { recursive: true });
    const skillIndexPath = path.join(skillDir, "index.json");
    yield* fs.writeFileString(skillIndexPath, JSON.stringify(skillIndex));
    const factory = yield* makeRegistryClientFactory({
      httpClient: HttpClient.make(() => Effect.die("A file Registry sends no requests.")),
      fileSystem: fs,
      path,
      authorization: passThroughRegistryAuthorization,
    });
    const client = yield* factory.forEndpoint(fileEndpoint(root));
    return { fs, factory, client, skillIndexPath };
  });

  it.effect("refuses a publish whose index changed after the phase's preview", () =>
    Effect.gen(function* () {
      const { fs, factory, client, skillIndexPath } = yield* fixture;
      const preview = yield* factory.withReadPhase(
        Effect.gen(function* () {
          yield* client.selectMany([skill]);
          return yield* client.previewExtensionPublishes(skillPublication);
        }),
      );
      const candidate = preview.candidates[0];
      if (candidate?.kind !== "resolved" || candidate.condition === undefined)
        return yield* Effect.die("Expected a resolved preview condition");
      const version = {
        version: exactVersion("2.0.0"),
        published: DateTime.makeUnsafe("2025-02-01T00:00:00Z"),
        integrity: "sha512-BBBB==",
        packages: [],
      };
      yield* fs.writeFileString(
        skillIndexPath,
        JSON.stringify({ ...skillIndex, versions: [version, ...skillIndex.versions] }),
      );

      const failure = yield* client
        .publishExtension({
          ...skill,
          version: exactVersion("2.0.0"),
          archive,
          metadata: version,
          visibilityInput: { intent: null, request: null },
          condition: candidate.condition,
          publicationSetDigest: preview.publicationSetDigest,
          publicationDescriptorDigest: candidate.descriptorDigest,
        })
        .pipe(Effect.flip);
      expect(failure).toMatchObject({
        category: "conflict",
        detail: "Publish precondition changed; preview again before publishing.",
      });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
