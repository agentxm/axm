import { availablePort } from "./loopback.js";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Schedule from "effect/Schedule";
import * as HttpClient from "effect/http/HttpClient";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as ChildProcess from "effect/process/ChildProcess";
import { controlNetwork, NetworkControlError } from "../scripts/registry-network/control.js";

/** Only a controller launched here belongs to the campaign scope. */
export const startQualityController = Effect.gen(function* () {
  const external = yield* Config.String("AXM_REGISTRY_NETWORK_API").pipe(Config.withDefault(""));
  if (external) return external;
  const port = yield* availablePort("127.0.0.1");
  const api = "http://127.0.0.1:" + port;
  const child = yield* ChildProcess.make(
    "toxiproxy-server",
    ["-host", "127.0.0.1", "-port", String(port)],
    {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      forceKillAfter: "1 second",
    },
  );
  const http = HttpClient.withScope(yield* HttpClient.HttpClient);
  const ready = http.get(api + "/version").pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error", cache: "no-store" }),
    Effect.flatMap((response) => Effect.as(response.text, response.status === 200)),
    Effect.scoped,
    Effect.timeout("200 millis"),
    Effect.catch(() => Effect.succeed(false)),
    Effect.repeat({ while: (value) => !value, schedule: Schedule.spaced("50 millis"), times: 99 }),
  );
  if (!(yield* Effect.raceFirst(ready, Effect.as(child.exitStatus, false))))
    return yield* new NetworkControlError({
      message: "The pinned Toxiproxy server did not become ready.",
    });
  return api;
});

/** A failed setup owns its own rollback. Stop only successfully acquired proxies. */
export const campaignProxy = Effect.fnUntraced(function* (
  api: string,
  worktree: string,
  upstream: string,
  profile: "typical" | "baseline",
) {
  const port = yield* availablePort("::1");
  return yield* Effect.acquireRelease(
    controlNetwork({ action: "start", api, worktree, upstream, profile, port }),
    () => controlNetwork({ action: "stop", api, worktree }).pipe(Effect.orDie),
  );
});
