import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import { ArtifactHttpClient } from "./http-download.js";
import { acquireHttpOffer } from "./http-package.js";

const inventoryRefusals: ReadonlyArray<{
  readonly name: string;
  readonly paths: ReadonlyArray<string>;
  readonly detail: string;
}> = [
  {
    name: "a parent-relative path after a valid file",
    paths: ["SKILL.md", "notes.md", "../escape.md"],
    detail: "HTTP file inventory contains an unsafe path",
  },
  {
    name: "parent directories differing only in case",
    paths: ["SKILL.md", "Docs/a.md", "docs/b.md"],
    detail: "HTTP file inventory contains colliding parent paths",
  },
  {
    name: "files differing only in Unicode normalization",
    paths: ["SKILL.md", "café.md", "café.md"],
    detail: "HTTP file inventory contains colliding parent paths",
  },
];

it.effect.each(inventoryRefusals)(
  "refuses $name before downloading any file",
  ({ paths, detail }) =>
    Effect.gen(function* () {
      const client = HttpClient.make(() => Effect.die("Refused inventory reached transport"));
      const failure = yield* acquireHttpOffer({
        name: "review",
        format: "files",
        artifacts: paths.map((path, index) => ({
          path,
          url: new URL(`https://example.test/artifact-${index}`),
        })),
      }).pipe(Effect.provideService(ArtifactHttpClient, client), Effect.flip);
      expect(failure._tag).toBe("SourceNotResolvable");
      expect(failure.detail).toBe(detail);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
