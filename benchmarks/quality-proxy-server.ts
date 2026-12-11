import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

/** Pick a local port without changing another campaign's controller or listeners. */
export async function availablePort(host: string) {
  const server = createServer();
  server.listen(0, host);
  await once(server, "listening");
  const address = server.address();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  if (!address || typeof address === "string") throw new Error("No TCP address allocated");
  return address.port;
}

/** An explicitly supplied Toxiproxy control server remains owned by the caller. */
export async function startQualityController() {
  const external = process.env["AXM_REGISTRY_NETWORK_API"];
  if (external) return { api: external, close: () => Promise.resolve() };
  const port = await availablePort("127.0.0.1");
  const api = "http://127.0.0.1:" + port;
  const processHandle = spawn("toxiproxy-server", ["-host", "127.0.0.1", "-port", String(port)], {
    stdio: "ignore",
  });
  await once(processHandle, "spawn");
  const exited = once(processHandle, "exit");
  const close = async () => {
    if (processHandle.exitCode === null && processHandle.signalCode === null) processHandle.kill();
    await exited;
  };
  try {
    for (let i = 0; i < 100 && processHandle.exitCode === null; i++) {
      const ready = await Effect.runPromise(
        Effect.gen(function* () {
          const http = yield* HttpClient.HttpClient;
          const response = yield* http.get(api + "/version");
          yield* response.text;
          return response.status === 200;
        }).pipe(
          Effect.scoped,
          Effect.timeout("200 millis"),
          Effect.catch(() => Effect.succeed(false)),
          Effect.provide(FetchHttpClient.layer),
        ),
      );
      if (ready) return { api, close };
      await delay(50);
    }
    throw new Error("Timed out starting the pinned Toxiproxy server");
  } catch (error) {
    await close();
    throw error;
  }
}
