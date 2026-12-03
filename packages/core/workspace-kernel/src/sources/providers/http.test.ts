import {
  MAX_ACQUIRED_TREE_BYTES,
  OperationScratchBudget,
  makeOperationScratchBudget,
} from "../../acquisition/index.js";
import { zipSync } from "fflate";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { ArtifactHttpClient, httpArtifactDigest } from "../http-download.js";
import { WELL_KNOWN_SCHEMA } from "../well-known-index.js";
import { createHttpSourceHostProvider } from "./http.js";

const options = {
  type: "skill",
  names: [],
  owner: Option.none(),
  versionRange: Option.none(),
} as const;

describe("HTTP discovery scratch admission", () => {
  it.effect("retains each offer's reservation and refuses the next offer before download", () =>
    Effect.gen(function* () {
      const bytes = new TextEncoder().encode("# Review\n");
      const index = JSON.stringify({
        $schema: WELL_KNOWN_SCHEMA,
        skills: ["one", "two"].map((name) => ({
          name,
          type: "skill-md",
          url: `${name}/SKILL.md`,
          digest: httpArtifactDigest(bytes),
        })),
      });
      const requests: string[] = [];
      const client = HttpClient.make((request) =>
        Effect.sync(() => {
          requests.push(request.url);
          return HttpClientResponse.fromWeb(
            request,
            new Response(request.url.endsWith("index.json") ? index : bytes),
          );
        }),
      );
      const budget = yield* makeOperationScratchBudget(MAX_ACQUIRED_TREE_BYTES);
      const failure = yield* createHttpSourceHostProvider()
        .find(
          { type: "http", kind: "index", url: new URL("https://example.test/index.json") },
          options,
        )
        .pipe(
          Effect.provideService(ArtifactHttpClient, client),
          Effect.provideService(OperationScratchBudget, budget),
          Effect.scoped,
          Effect.flip,
        );
      expect(failure).toMatchObject({ _tag: "SourceNotResolvable", category: "validation" });
      expect(failure.detail).toContain("scratch limit");
      expect(requests).toEqual([
        "https://example.test/index.json",
        "https://example.test/one/SKILL.md",
      ]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("HTTP collection bounds", () => {
  it.effect("shares the retained entry limit across archive offers", () =>
    Effect.gen(function* () {
      const payload = zipSync({
        "SKILL.md": new TextEncoder().encode("# Review"),
        ...Object.fromEntries(
          Array.from(
            { length: 5_999 },
            (_, index) => [`asset-${index}`, new Uint8Array()] as const,
          ),
        ),
      });
      const index = JSON.stringify({
        $schema: WELL_KNOWN_SCHEMA,
        skills: ["one", "two"].map((name) => ({
          name,
          type: "archive",
          url: `${name}.zip`,
          digest: httpArtifactDigest(payload),
        })),
      });
      const client = HttpClient.make((request) =>
        Effect.sync(() =>
          HttpClientResponse.fromWeb(
            request,
            new Response(request.url.endsWith("index.json") ? index : payload),
          ),
        ),
      );
      const failure = yield* createHttpSourceHostProvider()
        .find(
          { type: "http", kind: "index", url: new URL("https://example.test/index.json") },
          options,
        )
        .pipe(Effect.provideService(ArtifactHttpClient, client), Effect.result);
      expect(failure).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "SourceNotResolvable", category: "validation" },
      });
      expect(failure).toMatchObject({ failure: { detail: expect.stringMatching(/entry limit/i) } });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
