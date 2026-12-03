import { downloadHttpArtifact } from "@agentxm/workspace-kernel/sources";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { vi } from "vitest";
import {
  makeArtifactHttpClientLayer,
  makeRegistryHttpClientLayer,
  withAxmFetchPolicy,
} from "./runtime.js";

import { RegistryHttpClient, RegistryRequestAttempt } from "@agentxm/registry-client";

describe("withAxmFetchPolicy", () => {
  it("prevents release discovery from following redirects to another origin", async () => {
    const fetchImplementation = Object.assign(
      vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))),
      { preconnect: vi.fn() },
    );
    const fetchWithPolicy = withAxmFetchPolicy(fetchImplementation);

    await fetchWithPolicy("https://releases.axm.sh/latest.txt", { cache: "no-store" });

    await fetchWithPolicy("https://api.github.com/repos/agentxm/axm", {
      redirect: "follow",
      credentials: "include",
    });

    expect(fetchImplementation).toHaveBeenNthCalledWith(1, expect.anything(), {
      cache: "no-store",
      redirect: "manual",
    });
    expect(fetchImplementation).toHaveBeenNthCalledWith(2, expect.anything(), {
      redirect: "error",
      credentials: "omit",
    });
  });
});

describe("artifact transport policy", () => {
  it.effect("uses credential-free manual redirects through the runtime-owned Fetch client", () =>
    Effect.gen(function* () {
      const fetchImplementation = Object.assign(
        vi.fn(() => Promise.resolve(new Response("original bytes"))),
        { preconnect: vi.fn() },
      );
      const result = yield* downloadHttpArtifact(new URL("https://example.test/SKILL.md")).pipe(
        Effect.provide(makeArtifactHttpClientLayer(fetchImplementation)),
      );
      expect(new TextDecoder().decode(result.bytes)).toBe("original bytes");
      expect(fetchImplementation).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          redirect: "manual",
          credentials: "omit",
          headers: expect.not.objectContaining({
            authorization: expect.anything(),
            cookie: expect.anything(),
          }),
        }),
      );
    }),
  );
});

it.effect(
  "Registry fetch transport refuses redirects and keepalive for a request that is not replay-safe",
  () =>
    Effect.gen(function* () {
      const fetchImplementation = Object.assign(
        vi.fn(() => Promise.resolve(new Response("{}"))),
        { preconnect: vi.fn() },
      );
      const client = yield* RegistryHttpClient.pipe(
        Effect.provide(makeRegistryHttpClientLayer(fetchImplementation)),
      );
      yield* client.post("https://registry.example.test/v1/action").pipe(
        Effect.provideService(RegistryRequestAttempt, {
          n: 1,
          of: 1,
          requestId: "fixture",
          replaySafe: false,
          observeResponse: () => Effect.void,
        }),
      );
      expect(fetchImplementation).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        expect.objectContaining({ keepalive: false, redirect: "manual" }),
      );
    }),
);
