import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";

import { resolveSource } from "./resolve-source.js";
import { WorkspaceCatalogTest } from "./testing.js";

const catalog = WorkspaceCatalogTest({
  sources: [
    {
      type: "registry",
      name: "agentxm",
      location: decodeRegistryEndpointSync("https://registry.example.com"),
    },
    {
      type: "registry",
      name: "company",
      location: decodeRegistryEndpointSync("https://registry.company.test"),
    },
  ],
  defaultRegistry: "company",
});

const http = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.succeed(HttpClientResponse.fromWeb(request, new Response("offline", { status: 503 }))),
  ),
);
const TestLayer = Layer.mergeAll(
  catalog,
  Layer.provideMerge(RegistryTransportTest(http), NodeServices.layer),
);
const resolve = (input: string) => resolveSource(input).pipe(Effect.provide(TestLayer));

describe("resolveSource", () => {
  it.effect("resolves an unqualified Registry reference through the configured default", () =>
    Effect.gen(function* () {
      const source = yield* resolve("@acme/skills/review");
      expect(source).toMatchObject({
        type: "registry",
        name: "company",
        location: new URL("https://registry.company.test"),
      });
    }),
  );
});

describe("HTTPS archive selectors", () => {
  it.effect("accepts #extension and prints the generic archive selector", () =>
    Effect.gen(function* () {
      const source = yield* resolve(
        "https://example.test/extensions.zip#extension=knowledge%2Fhandbook",
      );
      expect(source).toMatchObject({
        type: "http",
        kind: "archive",
        entry: "knowledge/handbook",
      });
      expect(printSourceParams(source)).toBe(
        "https://example.test/extensions.zip#extension=knowledge%2Fhandbook",
      );
    }),
  );
});
