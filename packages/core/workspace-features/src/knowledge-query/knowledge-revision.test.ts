import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { captureKnowledgeCorpus, computeKnowledgeSourceRevision } from "./knowledge-revision.js";

const encoder = new TextEncoder();
const bytes = (value: string): Uint8Array => encoder.encode(value);

it.effect("retries a changing corpus and returns one stable capture", () =>
  Effect.gen(function* () {
    let reads = 0;
    const corpus = yield* captureKnowledgeCorpus(
      [{ bundle: "@agentxm/knowledge/platform", relativePath: "index.md" }],
      () => Effect.sync(() => bytes(reads++ === 0 ? "first" : "stable")),
    );

    expect(new TextDecoder().decode(corpus.sources[0]?.bytes)).toBe("stable");
    expect(corpus.sources[0]?.sourceRevision).toBe(computeKnowledgeSourceRevision(bytes("stable")));
  }),
);
