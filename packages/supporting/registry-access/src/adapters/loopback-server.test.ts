import { describe, expect, it } from "@effect/vitest";
import * as NodeHttp from "node:http";
import * as Effect from "effect/Effect";

import { LoopbackCallbackRejected, startLoopbackServer } from "./loopback-server.js";

const scheduleCallback = (url: string) => {
  return new Promise<{
    readonly statusCode: number | undefined;
    readonly body: string;
  }>((resolve, reject) => {
    const request = NodeHttp.get(url, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += String(chunk);
      });
      response.on("end", () =>
        resolve({
          statusCode: response.statusCode,
          body,
        }),
      );
    });
    request.on("error", reject);
  });
};

describe("startLoopbackServer", () => {
  it.effect("rejects a callback whose OAuth state does not match", () =>
    Effect.gen(function* () {
      const server = yield* startLoopbackServer("expected-state");
      const callback = new URL(server.redirectUri);
      callback.searchParams.set("code", "axm_pubac_wrong_state");
      callback.searchParams.set("state", "unexpected-state");
      callback.searchParams.set("iss", "https://agentxm.ai");
      const pageResponse = scheduleCallback(callback.href);

      const error = yield* Effect.flip(server.awaitCallback(1_000));
      const response = yield* Effect.promise(() => pageResponse);

      expect(error).toBeInstanceOf(LoopbackCallbackRejected);
      expect(error).toMatchObject({ reason: "invalid_callback" });
      expect(response.statusCode).toBe(400);
      expect(response.body).not.toContain("unexpected-state");
    }).pipe(Effect.scoped),
  );
});
