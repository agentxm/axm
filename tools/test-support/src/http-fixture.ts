import type * as http from "node:http";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";

export class HttpFixtureError extends Data.TaggedError("HttpFixtureError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

/** Vitest suites retain the listener until their own teardown hook runs. */
export const startHttpFixture = async (server: http.Server, host = "127.0.0.1") => {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const close = () =>
    new Promise<void>((resolve, reject) => {
      // Stop admission before closing stalled requests.
      server.close((error) => (error === undefined ? resolve() : reject(error)));
      server.closeAllConnections();
    });
  const address = server.address();
  if (address === null || typeof address === "string") {
    await close();
    throw new HttpFixtureError({ message: "Missing HTTP fixture port" });
  }
  const hostname = host.includes(":") ? `[${host}]` : host;
  return { url: `http://${hostname}:${address.port}`, close };
};

/** A single Effect test owns the listener in its scope. */
export const httpFixture = (server: http.Server, host = "127.0.0.1") =>
  Effect.acquireRelease(
    Effect.tryPromise({
      try: () => startHttpFixture(server, host),
      catch: (cause) => new HttpFixtureError({ message: "Could not bind HTTP fixture", cause }),
    }),
    ({ close }) => Effect.promise(close),
  ).pipe(Effect.map(({ url }) => url));
