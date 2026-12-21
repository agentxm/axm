import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import { resolveExternalLocator } from "./index.js";

describe("Generic Git package selectors", () => {
  it.effect.each([
    { path: "plugins/review", ref: undefined },
    { path: "plugins/review", ref: "feature/source-paths" },
    { path: "plugins/review + more", ref: "feature/one&two" },
    { path: "plugins/équipe", ref: "v1.0.0" },
  ])("roundtrips $path at $ref", ({ path, ref }) =>
    Effect.gen(function* () {
      const input = {
        type: "git",
        url: new URL("git://git.example.test/collection.git"),
        subPath: Option.some(path),
        ref: Option.fromUndefinedOr(ref),
      } as const;
      const printed = printSourceParams(input);
      const resolved = yield* resolveExternalLocator({
        pattern: "url-input",
        url: new URL(printed),
      });
      expect(resolved).toEqual(input);
    }),
  );
  it.effect.each([
    "path=../escape",
    "path=/absolute",
    "path=C%3A%2Fescape",
    "path=",
    "path=a&path=b",
    "path=a&extra=b",
  ])("rejects malformed bounded selector %s", (query) =>
    Effect.gen(function* () {
      const input = `git://git.example.test/collection.git#axm:${query}`;
      expect(
        yield* resolveExternalLocator({ pattern: "url-input", url: new URL(input) }).pipe(
          Effect.result,
        ),
      ).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "SourceSyntaxInvalid" },
      });
    }),
  );
});
