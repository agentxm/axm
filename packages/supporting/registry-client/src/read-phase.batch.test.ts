import * as Schema from "effect/Schema";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { ResolutionMetadataRequestSchema } from "@agentxm/registry-protocol/unstable/registry/resolution-metadata";
import * as Exit from "effect/Exit";
import * as Result from "effect/Result";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Option from "effect/Option";
import { RegistryTransportTest, testRegistryEndpoint } from "./testing.js";
import { extensionName, handle } from "./test-helpers.js";
import { PUBLISH_REGISTRY_REQUEST_POLICY } from "./request-policy.js";
import { RegistryClientFactory } from "./registry-client-factory.js";

const observedAt = "2026-09-22T00:00:00.000Z";
const page = {
  publisherBindingId: "hbnd_test",
  visibility: "public",
  archival: null,
  deprecation: null,
  revision: "a".repeat(64),
  observedAt,
  validUntil: "2026-09-22T00:00:30.000Z",
  versions: [{ version: "1.0.0", published: observedAt, integrity: "sha512-test" }],
  continuation: null,
};

it.effect("shares across clients only inside one phase and starts fresh after it ends", () =>
  Effect.gen(function* () {
    let requests = 0;
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        requests += 1;
        expect(new URL(request.url).pathname).toBe("/v1/resolutions");
        expect(request.method).toBe("POST");
        return HttpClientResponse.fromWeb(
          request,
          new Response(
            JSON.stringify({
              schemaVersion: 2,
              purpose: "select",
              selectionPolicyVersion: "1",
              observedAt,
              results: [{ key: "0", outcome: "metadata", page }],
            }),
            { status: 200 },
          ),
        );
      }),
    );
    yield* Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const first = yield* factory.forEndpoint(testRegistryEndpoint);
      const second = yield* factory.forEndpoint(testRegistryEndpoint);
      const isolated = yield* factory.forEndpoint(testRegistryEndpoint, {
        requestPolicy: PUBLISH_REGISTRY_REQUEST_POLICY,
      });
      const args = {
        owner: handle("@acme"),
        type: "skill" as const,
        name: extensionName("shared"),
      };
      yield* factory.withReadPhase(
        Effect.gen(function* () {
          yield* first.getExtensionIndex(args);
          yield* second.getExtensionIndex(args);
          expect(requests).toBe(1);
          yield* isolated.selectMany([args]);
          expect(requests).toBe(2);
        }),
      );
      yield* factory.withReadPhase(first.getExtensionIndex(args));
      expect(requests).toBe(3);
      // Retaining a client does not retain any phase's observations.
      yield* first.getExtensionIndex(args);
      const batch = yield* first.selectMany([args]);
      expect(batch.map((result) => Option.isSome(Result.getOrThrow(result)))).toEqual([true]);
      expect(requests).toBe(5);
    }).pipe(
      Effect.provide(
        Layer.provideMerge(
          RegistryTransportTest(Layer.succeed(HttpClient.HttpClient, http)),
          NodeServices.layer,
        ),
      ),
    );
  }),
);

it.effect("interrupts all abandoned waiters and retries within the open phase", () =>
  Effect.gen(function* () {
    const waiters = 2;
    const started = yield* Deferred.make<void>();
    let requests = 0;
    const interrupted = yield* Deferred.make<void>();
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        requests += 1;
        if (requests === 1) {
          yield* Deferred.succeed(started, undefined);
          return yield* Effect.never.pipe(
            Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined)),
          );
        }
        return HttpClientResponse.fromWeb(
          request,
          new Response(
            JSON.stringify({
              schemaVersion: 2,
              purpose: "select",
              selectionPolicyVersion: "1",
              observedAt,
              results: [{ key: "0", outcome: "metadata", page }],
            }),
            { status: 200 },
          ),
        );
      }),
    );
    yield* Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const client = yield* factory.forEndpoint(testRegistryEndpoint);
      const read = client.getExtensionIndex({
        owner: handle("@acme"),
        type: "skill",
        name: extensionName("shared"),
      });
      yield* factory.withReadPhase(
        Effect.gen(function* () {
          const abandoned = yield* Effect.forEach(Array.from({ length: waiters }), () =>
            Effect.forkChild(read),
          );
          yield* Deferred.await(started);
          for (const [index, fiber] of abandoned.entries()) {
            yield* Fiber.interrupt(fiber);
            if (index < abandoned.length - 1) {
              expect(yield* Deferred.isDone(interrupted)).toBe(false);
              expect(requests).toBe(1);
            }
          }
          yield* Deferred.await(interrupted);
          expect(Option.isSome(yield* read)).toBe(true);
          expect(requests).toBe(2);
        }),
      );
    }).pipe(
      Effect.provide(
        Layer.provideMerge(
          RegistryTransportTest(Layer.succeed(HttpClient.HttpClient, http)),
          NodeServices.layer,
        ),
      ),
    );
  }),
);

it.effect("keeps a distinct identity's shared batch alive for a remaining requester", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const release = yield* Deferred.make<void>();
    let requests = 0;
    let interrupted = false;
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        requests += 1;
        yield* Deferred.succeed(started, undefined);
        yield* Deferred.await(release).pipe(
          Effect.onInterrupt(() =>
            Effect.sync(() => {
              interrupted = true;
            }),
          ),
        );
        return HttpClientResponse.fromWeb(
          request,
          new Response(
            JSON.stringify({
              schemaVersion: 2,
              purpose: "select",
              selectionPolicyVersion: "1",
              observedAt,
              results: [
                { key: "0", outcome: "metadata", page },
                { key: "1", outcome: "metadata", page },
              ],
            }),
            { status: 200 },
          ),
        );
      }),
    );
    yield* Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      const client = yield* factory.forEndpoint(testRegistryEndpoint);
      const read = (name: string) =>
        client.getExtensionIndex({
          owner: handle("@acme"),
          type: "skill",
          name: extensionName(name),
        });
      yield* factory.withReadPhase(
        Effect.gen(function* () {
          const first = yield* Effect.forkChild(read("first"));
          const second = yield* Effect.forkChild(read("second"));
          yield* Deferred.await(started);
          yield* Fiber.interrupt(first);
          yield* Deferred.succeed(release, undefined);
          const result = yield* Fiber.join(second);
          expect(Option.map(result, (index) => index.name)).toEqual(
            Option.some(extensionName("second")),
          );
          expect(interrupted).toBe(false);
          expect(requests).toBe(1);
        }),
      );
    }).pipe(
      Effect.provide(
        Layer.provideMerge(
          RegistryTransportTest(Layer.succeed(HttpClient.HttpClient, http)),
          NodeServices.layer,
        ),
      ),
    );
  }),
);

it.effect.each(["scalar", "batch"] as const)(
  "invalidating a %s read interrupts transport and resuming opens a fresh generation",
  (mode) =>
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      let requests = 0;
      let stopped = false;
      const http = HttpClient.make((request) =>
        Effect.gen(function* () {
          requests++;
          if (requests === 1) {
            yield* Deferred.succeed(started, undefined);
            return yield* Effect.never.pipe(
              Effect.onInterrupt(() =>
                Effect.sync(() => {
                  stopped = true;
                }),
              ),
            );
          }
          return HttpClientResponse.fromWeb(
            request,
            Response.json({
              schemaVersion: 2,
              purpose: "select",
              selectionPolicyVersion: "1",
              observedAt,
              results: (mode === "scalar" ? ["0"] : ["0", "1"]).map((key) => ({
                key,
                outcome: "metadata",
                page,
              })),
            }),
          );
        }),
      );
      yield* Effect.gen(function* () {
        const factory = yield* RegistryClientFactory;
        const client = yield* factory.forEndpoint(testRegistryEndpoint);
        const shared = {
          owner: handle("@acme"),
          type: "skill" as const,
          name: extensionName("shared"),
        };
        const identities = [shared, { ...shared, name: extensionName("other") }];
        const read =
          mode === "scalar"
            ? client.getExtensionIndex(shared).pipe(Effect.map(Option.isSome))
            : client
                .selectMany(identities)
                .pipe(
                  Effect.map(
                    (results) =>
                      results.length === identities.length &&
                      results.every(
                        (result) => Result.isSuccess(result) && Option.isSome(result.success),
                      ),
                  ),
                );
        yield* factory.withReadPhase(
          Effect.gen(function* () {
            const active = yield* Effect.forkChild(read);
            yield* Deferred.await(started);
            yield* factory.invalidateReadPhase;
            expect(stopped).toBe(true);
            expect(Exit.hasInterrupts(yield* Fiber.await(active))).toBe(true);
            const closed = yield* Effect.result(read);
            expect(Result.getFailure(closed)).toEqual(
              Option.some(expect.objectContaining({ category: "conflict" })),
            );
            yield* factory.observeReadySelections(
              identities.map((identity) => ({ endpoint: testRegistryEndpoint, identity })),
            );
            expect(requests).toBe(1);
            yield* factory.resumeReadPhase;
            expect(yield* read).toBe(true);
            expect(requests).toBe(2);
          }),
        );
      }).pipe(
        Effect.provide(
          Layer.provideMerge(
            RegistryTransportTest(Layer.succeed(HttpClient.HttpClient, http)),
            NodeServices.layer,
          ),
        ),
      );
    }),
);

it.effect(
  "keeps the same identity at separate Registry endpoints in separate batches and cache entries",
  () =>
    Effect.gen(function* () {
      const endpoints = [
        testRegistryEndpoint,
        decodeRegistryEndpointSync("https://second.example.test"),
      ];
      const origins: string[] = [];
      const http = HttpClient.make((request) =>
        Effect.sync(() => {
          const origin = new URL(request.url).origin;
          origins.push(origin);
          if (request.body._tag !== "Uint8Array") throw new Error("Expected selection request");
          const input = Schema.decodeUnknownSync(
            Schema.fromJsonString(ResolutionMetadataRequestSchema),
          )(new TextDecoder().decode(request.body.body));
          expect(input.items).toHaveLength(1);
          return HttpClientResponse.fromWeb(
            request,
            Response.json({
              schemaVersion: 2,
              purpose: "select",
              selectionPolicyVersion: "1",
              observedAt,
              results: input.items.map(({ key }) => ({
                key,
                outcome: "metadata",
                page: {
                  ...page,
                  publisherBindingId: origin,
                },
              })),
            }),
          );
        }),
      );
      yield* Effect.gen(function* () {
        const factory = yield* RegistryClientFactory;
        const clients = yield* Effect.forEach(endpoints, (endpoint) =>
          factory.forEndpoint(endpoint),
        );
        const readBoth = Effect.forEach(
          clients,
          (client) =>
            client.getExtensionIndex({
              owner: handle("@acme"),
              type: "skill",
              name: extensionName("shared"),
            }),
          { concurrency: clients.length },
        );
        yield* factory.withReadPhase(
          Effect.gen(function* () {
            const first = yield* readBoth;
            const repeated = yield* readBoth;
            expect(
              first.map((value) => Option.map(value, (index) => index.publisherBindingId)),
            ).toEqual(endpoints.map((endpoint) => Option.some(new URL(endpoint.href).origin)));
            expect(repeated).toEqual(first);
            expect(origins.sort()).toEqual(
              endpoints.map((endpoint) => new URL(endpoint.href).origin).sort(),
            );
          }),
        );
      }).pipe(
        Effect.provide(
          Layer.provideMerge(
            RegistryTransportTest(Layer.succeed(HttpClient.HttpClient, http)),
            NodeServices.layer,
          ),
        ),
      );
    }),
);
