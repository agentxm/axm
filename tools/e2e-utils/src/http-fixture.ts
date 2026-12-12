import type * as http from "node:http";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";

class HttpFixtureError extends Data.TaggedError("HttpFixtureError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

interface Listener {
  readonly url: string;
  readonly close: Effect.Effect<void>;
}

/** Bind one loopback port and stop admission before closing stalled requests. */
const listen = (server: http.Server, host: string) =>
  Effect.callback<Listener, HttpFixtureError>((resume) => {
    const close = Effect.callback<void>((done) => {
      server.close((error) => done(error === undefined ? Effect.void : Effect.die(error)));
      server.closeAllConnections();
    });
    const failed = (cause: Error) =>
      resume(Effect.fail(new HttpFixtureError({ message: "Could not bind HTTP fixture", cause })));
    server.once("error", failed);
    server.listen(0, host, () => {
      server.off("error", failed);
      const address = server.address();
      if (address === null || typeof address === "string") {
        return resume(
          close.pipe(
            Effect.andThen(
              Effect.fail(new HttpFixtureError({ message: "Missing HTTP fixture port" })),
            ),
          ),
        );
      }
      const hostname = host.includes(":") ? `[${host}]` : host;
      resume(Effect.succeed({ url: `http://${hostname}:${address.port}`, close }));
    });
  });

export const httpFixture = (server: http.Server, host = "127.0.0.1") =>
  Effect.acquireRelease(listen(server, host), (listener) => listener.close).pipe(
    Effect.map((listener) => listener.url),
  );

/** Vitest suites retain the listener until their own teardown hook runs. */
export const startHttpFixture = async (server: http.Server, host = "127.0.0.1") => {
  const listener = await Effect.runPromise(listen(server, host));
  return { url: listener.url, close: () => Effect.runPromise(listener.close) };
};
