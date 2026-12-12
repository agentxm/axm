import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { ArtifactHttpClient, downloadHttpArtifact } from "./http-download.js";

it.effect("releases each unread artifact body before redirecting or returning a refusal", () =>
  Effect.gen(function* () {
    const events: string[] = [];
    const client = HttpClient.make((request, url, signal) =>
      Effect.sync(() => {
        events.push(url.pathname);
        signal.addEventListener("abort", () => events.push("released"), { once: true });
        return HttpClientResponse.fromWeb(
          request,
          new Response(
            new ReadableStream(),
            url.pathname === "/start"
              ? { status: 302, headers: { location: "/missing" } }
              : { status: 404 },
          ),
        );
      }),
    );
    const failure = yield* downloadHttpArtifact(new URL("https://example.com/start")).pipe(
      Effect.provideService(ArtifactHttpClient, client),
      Effect.flip,
    );
    expect(failure).toMatchObject({ _tag: "SourceNotResolvable", category: "not_found" });
    expect(events).toEqual(["/start", "released", "/missing", "released"]);
  }),
);
