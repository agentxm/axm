import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { describe, expect, it } from "@effect/vitest";

import { rememberLatestRelease } from "@agentxm/cli-maintenance/self-update/application";
import { LatestReleaseCheckLive } from "@agentxm/cli-maintenance/self-update/composition";
import { UpdateCheckCacheLive } from "./cli-runtime/update-cache.js";
import { snapshotDirectory } from "@agentxm/cli-maintenance/self-update/testing/native";
import { makeTestScreen } from "./test-support/test-screen.js";
import { withUpdateCheck } from "./update-check-startup.js";

const temporaryHome = () => fs.mkdtempSync(path.join(os.tmpdir(), "axm-startup-env-"));

const servicesFor = (home: string, value: string, http: HttpClient.HttpClient) => {
  const platform = Layer.mergeAll(
    NodeServices.layer,
    ConfigProvider.layer(
      ConfigProvider.fromEnv({
        env: { AXM_USER_HOME: home, AXM_NO_UPDATE_CHECK: value },
      }),
    ),
  );
  const httpLayer = Layer.succeed(HttpClient.HttpClient, http);
  return Layer.mergeAll(
    platform,
    httpLayer,
    UpdateCheckCacheLive.pipe(Layer.provide(platform)),
    LatestReleaseCheckLive.pipe(Layer.provide(httpLayer)),
    makeTestScreen().layer,
  );
};

describe("Startup update suppression", () => {
  // An attended human terminal is where a check would otherwise run; each
  // output or interaction mode departs from it once under suppression, and
  // the unsuppressed row is the control that a notice would appear.
  const attended = { json: false, nonInteractive: false, tty: true, agent: false };
  for (const { value, json, nonInteractive, tty, agent } of [
    { value: "1", ...attended },
    { value: "true", ...attended },
    { value: "1", ...attended, json: true },
    { value: "1", ...attended, nonInteractive: true },
    { value: "1", ...attended, tty: false },
    // An agent session may check without a terminal.
    { value: "1", ...attended, tty: false, agent: true },
    { value: "0", ...attended },
  ]) {
    const disabled = value === "1" || value === "true";
    it.effect(
      `AXM_NO_UPDATE_CHECK=${value}, JSON=${json}, unattended=${nonInteractive}, TTY=${tty}, agent=${agent}`,
      () => {
        const home = temporaryHome();
        const requests: string[] = [];
        const notices: string[] = [];
        const http = HttpClient.make((request) =>
          Effect.sync(() => {
            requests.push(request.url);
            return HttpClientResponse.fromWeb(request, new Response("command response"));
          }),
        );
        return Effect.gen(function* () {
          yield* rememberLatestRelease("2.0.0");
          const before = snapshotDirectory(home);
          const command = Effect.gen(function* () {
            const client = yield* HttpClient.HttpClient;
            return yield* (yield* client.get("https://command.example.test/required-operation"))
              .text;
          });
          const response = yield* withUpdateCheck(
            (start) =>
              start({
                route: ["list"],
                isJsonOutput: json,
                isNonInteractive: nonInteractive,
                isStderrTTY: tty,
                isAgentSession: agent,
              }).pipe(Effect.andThen(command)),
            {
              localVersion: "1.0.0",
              printNotification: (message) =>
                Effect.sync(() => {
                  notices.push(message);
                }),
            },
          );
          if (disabled) expect(notices).toEqual([]);
          else expect(notices).toEqual([expect.stringContaining("2.0.0")]);
          expect(response).toBe("command response");
          expect(requests).toEqual(["https://command.example.test/required-operation"]);
          expect(snapshotDirectory(home)).toEqual(before);
        }).pipe(
          Effect.provide(servicesFor(home, value, http)),
          Effect.ensuring(Effect.sync(() => fs.rmSync(home, { recursive: true, force: true }))),
        );
      },
    );
  }

  it.effect("without suppression, a missing cache reaches the real startup request path", () => {
    const home = temporaryHome();
    const requests: string[] = [];
    const carriedAuthorization: boolean[] = [];
    return Effect.gen(function* () {
      const observed = yield* Deferred.make<void>();
      const http = HttpClient.make((request) =>
        Effect.gen(function* () {
          requests.push(request.url);
          carriedAuthorization.push("authorization" in request.headers);
          const response = HttpClientResponse.fromWeb(request, new Response(null, { status: 503 }));
          yield* Deferred.succeed(observed, undefined);
          return response;
        }),
      );
      let released = false;
      const command = Deferred.await(observed).pipe(
        Effect.andThen(
          Effect.addFinalizer(() =>
            Effect.sync(() => {
              released = true;
            }),
          ),
        ),
      );
      yield* withUpdateCheck(
        (start) =>
          start({
            route: ["list"],
            isJsonOutput: false,
            isNonInteractive: false,
            isStderrTTY: true,
            isAgentSession: false,
          }).pipe(Effect.andThen(command)),
        { localVersion: "1.0.0" },
      ).pipe(Effect.provide(servicesFor(home, "0", http)));
      expect(requests).toEqual(["https://releases.axm.sh/latest.txt"]);
      expect(carriedAuthorization).toEqual([false]);
      expect(released).toBe(false);
    }).pipe(Effect.ensuring(Effect.sync(() => fs.rmSync(home, { recursive: true, force: true }))));
  });
});
