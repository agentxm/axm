import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { REDACTED_SECRET } from "@agentxm/host-primitives";

import { ReleaseVerificationDocumentSchema, VerifyPublishedReleases } from "../index.js";
import { archiveBytes, makeHttpWorld, referenceRequest } from "./test-helpers.js";

describe("Release verification results", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "redacts credentials a Registry problem quotes from the completed result it reports",
    () =>
      Effect.gen(function* () {
        const shaped = "axms_Q7f2Lm9xVb3Kp8Rt5Wn1Zc4H";
        const echoed = "proxy-echo-7Hq2";
        const world = makeHttpWorld({
          releases: [
            { name: "review", version: "1.0.0", archive: archiveBytes("review 1.0.0") },
            { name: "withheld", version: "1.0.0", archive: archiveBytes("withheld 1.0.0") },
          ],
          archiveProblem: (name) =>
            name === "withheld"
              ? {
                  type: "https://registry.agentxm.ai/v1/problems/forbidden",
                  title: "Forbidden",
                  code: "forbidden",
                  detail: `Archive withheld by the proxy: credential ${shaped} (session ${echoed}) is not admitted.`,
                  token: echoed,
                }
              : undefined,
        });
        cleanups.push(world.cleanup);
        const document = yield* world.provide(
          VerifyPublishedReleases.verify(
            referenceRequest(["@acme/skills/review@1.0.0", "@acme/skills/withheld@1.0.0"]),
          ),
        );
        expect(document.releases[1]?.archive.failure?.message).toBe(
          `Archive withheld by the proxy: credential ${REDACTED_SECRET} (session ${REDACTED_SECRET}) is not admitted.`,
        );
        // The human view renders only this document's text, so what the
        // emitted document omits, the view cannot print.
        const emitted = JSON.stringify(
          yield* Schema.encodeEffect(ReleaseVerificationDocumentSchema)(document),
        );
        expect(emitted).not.toContain(shaped);
        expect(emitted).not.toContain(echoed);
      }),
  );
});
