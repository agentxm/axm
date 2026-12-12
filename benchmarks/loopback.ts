import { once } from "node:events";
import { createServer } from "node:net";
import * as Effect from "effect/Effect";
import { fixtureFailure } from "./observability-contract.js";
/** The temporary listener closes before the selected port is handed to the fixture. */
export const availablePort = (host: string) =>
  Effect.tryPromise({
    try: async () => {
      const server = createServer();
      server.listen(0, host);
      await once(server, "listening");
      const address = server.address();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      if (!address || typeof address === "string") throw new Error("No TCP address allocated");
      return address.port;
    },
    catch: (cause) => fixtureFailure("Cannot allocate a loopback port. " + String(cause)),
  });
