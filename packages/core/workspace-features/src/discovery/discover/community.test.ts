import * as http from "node:http";
import { pathToFileURL } from "node:url";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import { npmPackageHost } from "../../testing/test-helpers.js";
import { describe, expect, it } from "@effect/vitest";
import { RegistryClientFactoryTest } from "@agentxm/registry-client/testing";
import { PackageContentAdapters, npmPackageContent } from "@agentxm/workspace-kernel/sources";
import { memoryPackageAdapter } from "@agentxm/workspace-kernel/sources/testing";
import { DiscoverExtensions } from "../discover-extensions.js";
import { DiscoveryRegistryTest, makeDiscoveryProject } from "../testing.js";

const canonical = "https://registry.agentxm.ai";
const source = { type: "registry", url: canonical };
const release = (name: string, recommended: boolean, inRange: boolean) => ({
  source,
  ref: `@acme/skills/${name}`,
  resolved: true,
  extension: {
    owner: "acme",
    name,
    type: "skills",
    resolution: { type: "registry", version: "1.2.3" },
  },
  attestedBy: recommended ? ["package", "extension"] : ["extension"],
  packageVersionInRange: inRange,
  official: recommended && inRange,
});
const result = (purl: string, version: string, extensions: unknown[]) => ({
  purl,
  version,
  status: "resolved",
  extensions,
});
const project = Effect.acquireRelease(Effect.sync(makeDiscoveryProject), (fixture) =>
  Effect.sync(fixture.cleanup),
);

describe("Community matches", () => {
  it.effect(
    "sends only observed software identity and Registry claims over HTTP, and scopes all evidence",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const fixture = yield* project;
          const requests: unknown[] = [];
          const lookup = yield* Effect.acquireRelease(
            Effect.promise(
              () =>
                new Promise<http.Server>((resolve, reject) => {
                  const server = http.createServer((request, response) => {
                    const chunks: Buffer[] = [];
                    request.on("data", (bytes: Buffer) => chunks.push(bytes));
                    request.on("end", () => {
                      requests.push({
                        method: request.method,
                        path: request.url,
                        authorization: request.headers.authorization !== undefined,
                        body: JSON.parse(Buffer.concat(chunks).toString()),
                      });
                      response.writeHead(200, {
                        "Content-Type": "application/json",
                        Connection: "close",
                      });
                      response.end(
                        JSON.stringify({
                          results: [
                            result("pkg:npm/widget", "3.2.0", [
                              release("review", true, true),
                              release("older", true, false),
                              release("community", false, true),
                              release("unsupported", false, false),
                            ]),
                            result("pkg:npm/extra", "1.2.0", [release("usable", false, true)]),
                            result("pkg:npm/extra", "9.0.0", [
                              release("other-release", false, true),
                            ]),
                            result("pkg:npm/private", "1.0.0", [
                              release("unrequested", false, true),
                            ]),
                          ],
                        }),
                      );
                    });
                  });
                  server.once("error", reject);
                  server.listen(0, "127.0.0.1", () => resolve(server));
                }),
            ),
            (server) =>
              Effect.promise(() => new Promise<void>((resolve) => server.close(() => resolve()))),
          );
          const local = lookup.address();
          if (local === null || typeof local === "string") throw new Error("Missing server");
          const client = (yield* HttpClient.HttpClient).pipe(
            HttpClient.mapRequest((request) => {
              const url = new URL(request.url);
              if (url.origin !== canonical) throw new Error("Unexpected Registry endpoint");
              return HttpClientRequest.setUrl(
                request,
                `http://127.0.0.1:${local.port}${url.pathname}${url.search}`,
              );
            }),
          );
          const layer = RegistryClientFactoryTest(Layer.succeed(HttpClient.HttpClient, client));
          fixture.writeJson("package.json", {
            dependencies: { alias: "npm:widget@^3", extra: "1.2.0", private: "1.0.0" },
          });
          fixture.writeJson("node_modules/private/package.json", {
            name: "private",
            version: "1.0.0",
          });
          fixture.writeJson("node_modules/extra/package.json", { name: "extra", version: "1.2.0" });
          const ref = "@acme/skills/review";
          const embedded = { ref, source: { type: "package", path: "skills/review" } };
          fixture.writeJson("node_modules/alias/package.json", {
            name: "widget",
            version: "3.2.0",
            agentExtensions: [
              embedded,
              embedded,
              { ref },
              { ref: "@acme/skills/older" },
              { ref: "@acme/skills/local", source: { type: "path", path: "private-content" } },
              {
                ref: "@acme/skills/other",
                source: { type: "git", url: pathToFileURL(fixture.root + "/no-repository").href },
              },
            ],
          });
          fixture.writeFile("node_modules/alias/skills/review/SKILL.md", "Local release body");
          fixture.writeJson("private-content/skill.json", {
            owner: "@acme",
            type: "skill",
            name: "local",
            version: "1.0.0",
          });
          const query = (community: string[]) =>
            DiscoverExtensions.query({ projectDir: fixture.root, community }).pipe(
              Effect.provide(layer),
            );
          const before = fixture.snapshot();
          expect(yield* Effect.flip(query(["alias", "unknown"]))).toMatchObject({
            category: "usage",
          });
          expect(requests).toEqual([]);
          const { document } = yield* query(["alias", "extra", "npm:extra", "alias"]);
          expect(document.coverage).toEqual({ local: "complete", community: "complete" });
          expect(document.items.map((item) => item.keys)).toEqual([["extra"], ["alias"]]);
          expect(document.items[0]?.extensions).toMatchObject([
            { ref: "@acme/skills/usable", recommended: false, embedded: false, official: false },
          ]);
          const rows = document.items[1]?.extensions ?? [];
          expect(rows.filter((row) => row.ref === ref)).toMatchObject([
            { embedded: true, recommended: true, official: false, declarationIndexes: [0, 1] },
            { embedded: false, recommended: true, official: true, packageVersionInRange: true },
          ]);
          expect(rows.filter((row) => row.packageVersionInRange === false)).toMatchObject([
            {
              ref: "@acme/skills/older",
              recommended: true,
              reason: "out-of-range",
              official: false,
              previews: [],
            },
            {
              ref: "@acme/skills/unsupported",
              recommended: false,
              reason: "out-of-range",
              official: false,
              previews: [],
            },
          ]);
          expect(rows.find((row) => row.ref === "@acme/skills/community")).toMatchObject({
            recommended: false,
            official: false,
            previews: [
              ["axm", "skills", "install", "agentxm:@acme/skills/community@1.2.3", "--preview"],
            ],
          });
          expect(rows.find((row) => row.source.type === "path")?.resolved).toBe(true);
          yield* Effect.promise(() =>
            expect(JSON.stringify(requests, null, 2) + "\n").toMatchFileSnapshot(
              "./__snapshots__/community.txt",
            ),
          );
          expect(fixture.snapshot()).toEqual(before);
          const normal = yield* query([]);
          expect(
            normal.document.items
              .flatMap((pkg) => pkg.extensions)
              .some((row) => row.ref === "@acme/skills/community"),
          ).toBe(false);
          expect(requests).toHaveLength(2);
        }),
      ).pipe(Effect.provide(Layer.merge(npmPackageHost, FetchHttpClient.layer))),
  );

  it.effect(
    "rejects ambiguous selectors before I/O and sends only a qualified non-semver identity",
    () => {
      const registry = DiscoveryRegistryTest(() => ({
        body: { results: [result("pkg:generic/widget", "r42", [])] },
      }));
      const memory = memoryPackageAdapter({
        type: "generic",
        key: "widget",
        name: "widget",
        version: "r42",
        files: { "SKILL.md": "Review" },
      });
      return Effect.scoped(
        Effect.gen(function* () {
          const fixture = yield* project;
          fixture.writeJson("package.json", { dependencies: { widget: "^1", missing: "1.0.0" } });
          fixture.writeJson("node_modules/widget/package.json", {
            name: "widget",
            version: "1.0.0",
          });
          fixture.writeFile("node_modules/widget/SKILL.md", "Review");
          const query = (community: string[]) =>
            DiscoverExtensions.query({ projectDir: fixture.root, community }).pipe(
              Effect.provideService(PackageContentAdapters, [npmPackageContent, memory.adapter]),
            );
          for (const key of ["widget", "missing", "unknown", "other:widget"]) {
            const failure = yield* Effect.flip(query([key]));
            expect(failure).toMatchObject({ category: "usage" });
          }
          expect(registry.requests).toEqual([]);
          const { document } = yield* query(["generic:widget"]);
          expect(document.items.map((pkg) => pkg.extensions[0]?.previews[0]?.[3])).toEqual([
            "package:generic/widget//.",
            "package:npm/widget//.",
          ]);
          expect(registry.requests.map((request) => request.body)).toEqual([
            {
              client: { axmVersion: expect.any(String) },
              packages: [{ purl: "pkg:generic/widget", version: "r42", declaredExtensions: [] }],
            },
          ]);
          expect(document.coverage.community).toBe("complete");
        }),
      ).pipe(Effect.provide(registry.layer.pipe(Layer.provideMerge(npmPackageHost))));
    },
  );

  it.effect("withholds previews when the Registry omits a submitted package attestation", () => {
    const registry = DiscoveryRegistryTest(() => ({
      body: {
        results: [
          result("pkg:npm/widget", "1.0.0", [
            release("review", false, true),
            { ...release("other", true, true), attestedBy: [] },
          ]),
        ],
      },
    }));
    return Effect.scoped(
      Effect.gen(function* () {
        const fixture = yield* project;
        fixture.writeJson("package.json", { dependencies: { widget: "^1" } });
        fixture.writeJson("node_modules/widget/package.json", {
          name: "widget",
          version: "1.0.0",
          agentExtensions: [{ ref: "@acme/skills/review" }, { ref: "@acme/skills/other" }],
        });
        const { document } = yield* DiscoverExtensions.query({
          projectDir: fixture.root,
          community: ["widget"],
        });
        expect(document.coverage.community).toBe("incomplete");
        const entries = document.items[0]?.extensions ?? [];
        expect(entries).toHaveLength(2);
        for (const entry of entries)
          expect(entry).toMatchObject({
            resolved: false,
            recommended: true,
            official: null,
            reason: "unconfirmed-response",
            previews: [],
          });
      }),
    ).pipe(Effect.provide(registry.layer.pipe(Layer.provideMerge(npmPackageHost))));
  });

  it.effect(
    "suppresses conflicting same-release claims, retaining local rows through an outage",
    () => {
      const registry = DiscoveryRegistryTest(() => ({
        status: 400,
        body: { status: 400, title: "Invalid input", type: "about:blank" },
      }));
      return Effect.scoped(
        Effect.gen(function* () {
          const fixture = yield* project;
          fixture.writeJson("package.json", {
            dependencies: { one: "npm:widget@*", two: "npm:widget@*" },
          });
          for (const name of ["one", "two"]) {
            fixture.writeJson(`node_modules/${name}/package.json`, {
              name: "widget",
              version: "1.0.0",
              agentExtensions: [{ ref: `@acme/skills/${name}` }],
            });
            fixture.writeFile(`node_modules/${name}/SKILL.md`, name);
          }
          const { document } = yield* DiscoverExtensions.query({
            projectDir: fixture.root,
            community: ["one"],
          });
          expect(document.registryAvailable).toBe(false);
          expect(document.coverage.community).toBe("incomplete");
          expect(
            document.items.map((pkg) => pkg.extensions.map((entry) => entry.official)),
          ).toEqual([
            [false, null],
            [false, null],
          ]);
          expect(document.items.map((pkg) => pkg.extensions[1]?.reason)).toEqual([
            "conflicting-registry-claims",
            "conflicting-registry-claims",
          ]);
          expect(registry.requests.map((request) => request.body)).toMatchObject([
            { packages: [{ purl: "pkg:npm/widget", version: "1.0.0", declaredExtensions: [] }] },
          ]);
        }),
      ).pipe(Effect.provide(registry.layer.pipe(Layer.provideMerge(npmPackageHost))));
    },
  );
});
