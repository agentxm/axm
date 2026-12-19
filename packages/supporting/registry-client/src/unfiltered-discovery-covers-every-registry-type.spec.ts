import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import {
  extensionTypesInstallableFrom,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/common";
import { defineSpecification } from "@agentxm/specification-metadata";
import { handle, localRegistryClient, remoteRegistryClient } from "./test-helpers.js";

export const specification = defineSpecification({
  requirement: "registry-client/unfiltered-discovery-covers-every-registry-type",
  title: "Discovery without a type filter covers every Registry extension type",
  statement:
    "AXM shall treat an extension discovery request that names no extension type as a request for every extension type a Registry holds, on both the file and HTTP Registry transports.",
  class: "functional",
  role: "interface",
  goals: ["trustworthy-distribution"],
  boundary: "memory",
  boundaryRationale:
    "A recorded directory tree and recorded HTTP requests expose which extension types each transport reads through the public client factory; no native file or network state is observed.",
  methods: ["example", "contract"],
  derivedFrom: ["packages/supporting/registry-client/specs/registry-openapi.json"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const registryTypes = extensionTypesInstallableFrom("registry");
const owner = "@acme";
const name = "example";
const indexFor = (type: string) => ({
  owner,
  type,
  name,
  publisherBindingId: "hbnd_fixture",
  archival: null,
  deprecation: null,
  versions: [
    { version: "1.0.0", published: "2025-01-01T00:00:00.000Z", integrity: "sha512-AAAA==" },
  ],
});
const unfiltered = { owner: handle(owner), types: [], limit: Option.none(), offset: 0 };

describe("Discovery without a type filter", () => {
  it("has more Registry extension types to cover than skills, MCP extensions, and packs", () => {
    expect(registryTypes).toEqual(
      expect.arrayContaining([
        "skill",
        "mcp-server",
        "subagent",
        "rule",
        "hook",
        "knowledge",
        "pack",
      ]),
    );
  });

  it.effect("returns an owner's extensions of every type from a file Registry", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const ownerDirectory = `/registry/extensions/${owner}`;
      const directories = new Map<string, ReadonlyArray<string>>([
        ["/registry/extensions", [owner]],
        [ownerDirectory, registryTypes.map(toExtensionTypePlural)],
        ...registryTypes.map(
          (type) => [`${ownerDirectory}/${toExtensionTypePlural(type)}`, [name]] as const,
        ),
      ]);
      const files = new Map(
        registryTypes.map((type) => [
          `${ownerDirectory}/${toExtensionTypePlural(type)}/${name}/index.json`,
          JSON.stringify(indexFor(type)),
        ]),
      );
      const fs = FileSystem.makeNoop({
        readDirectory: (location) => Effect.succeed([...(directories.get(location) ?? [])]),
        exists: (location) => Effect.succeed(files.has(location) || directories.has(location)),
        readFileString: (location) => {
          const content = files.get(location);
          return content === undefined
            ? Effect.fail(
                PlatformError.systemError({
                  _tag: "NotFound",
                  module: "FileSystem",
                  method: "readFileString",
                  pathOrDescriptor: location,
                }),
              )
            : Effect.succeed(content);
        },
      });
      const client = yield* localRegistryClient("/registry", fs, path);

      const result = yield* client.getExtensionsByScope({ ...unfiltered, names: [] });

      expect(result.extensions.map((extension) => extension.type)).toEqual(registryTypes);
    }).pipe(Effect.provide(Path.layer)),
  );

  it.effect("asks an HTTP Registry for a named extension under every type", () =>
    Effect.gen(function* () {
      const requested: Array<string> = [];
      const http = HttpClient.make((request) =>
        Effect.sync(() => {
          const segments = decodeURIComponent(new URL(request.url).pathname).split("/");
          const plural = segments.at(-2) ?? "";
          requested.push(plural);
          const type = registryTypes.find((entry) => toExtensionTypePlural(entry) === plural);
          return HttpClientResponse.fromWeb(
            request,
            type === undefined
              ? new Response(null, { status: 404 })
              : Response.json(indexFor(type)),
          );
        }),
      );
      const client = yield* remoteRegistryClient(
        http,
        FileSystem.makeNoop({}),
        yield* Path.Path,
        "/isolated-user",
      );

      const result = yield* client.getExtensionsByScope({ ...unfiltered, names: [name] });

      expect([...requested].sort()).toEqual(registryTypes.map(toExtensionTypePlural).sort());
      expect(result.extensions.map((extension) => extension.type)).toEqual(registryTypes);
    }).pipe(Effect.provide(Path.layer)),
  );
});
