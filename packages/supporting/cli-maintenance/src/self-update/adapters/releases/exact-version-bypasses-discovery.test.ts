import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { CliReleaseCatalog, selectUpgradeRelease } from "../../application/index.js";
import { makeCliReleaseCatalog } from "./index.js";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";

const catalog = makeCliReleaseCatalog(
  HttpClient.make((request) =>
    Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request,
          description: "Discovery must not run for exact requests",
        }),
      }),
    ),
  ),
);
const resolve = (requestedVersion: string) =>
  selectUpgradeRelease({
    requestedVersion,
    localVersion: "1.0.0",
    binaryName: "axm-linux-x64",
  }).pipe(Effect.provideService(CliReleaseCatalog, catalog));

describe("Exact upgrade selection", () => {
  it.effect("derives the immutable coordinate without latest-release discovery", () =>
    Effect.gen(function* () {
      const result = yield* resolve("1.2.3");
      expect(result.source).toBe("exact-version");
      expect(result.release).toEqual({
        tagName: "cli-v1.2.3",
        binaryAssetUrl: "https://releases.axm.sh/cli-v1.2.3/axm-linux-x64",
        checksumAssetUrl: "https://releases.axm.sh/cli-v1.2.3/SHA256SUMS",
      });
    }),
  );

  it.effect.each(["v1.2.3", "1.2.3-beta.1", "01.2.3"])("rejects %s", (version) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(resolve(version));
      expect(error.category).toBe("validation");
    }),
  );
});
