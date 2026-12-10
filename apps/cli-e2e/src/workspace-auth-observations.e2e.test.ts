import * as Effect from "effect/Effect";
import { expect, it } from "@effect/vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { startDeviceAuthServer } from "@agentxm/test-support/auth-server";
import { makeEnvironmentProcessFixture } from "./test-support/environment-process-fixture.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/login/new-account-opens-account-creation",
    "cli/login/reuses-pending-authorization",
    "cli/login/device-sign-in-waits-in-one-invocation",
    "cli/token/list/reports-token-inventory",
  ],
  boundary: "process",
  rationale:
    "The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.",
});
it.live(
  "reuses a pending login and replaces it only for explicit restart or established-session approval",
  () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.acquireRelease(
        Effect.sync(makeEnvironmentProcessFixture),
        (value) => Effect.sync(value.cleanup),
      );
      const server = yield* Effect.acquireRelease(startDeviceAuthServer("pending"), (value) =>
        value.close.pipe(Effect.orDie),
      );
      yield* Effect.promise(async () => {
        fixture.writeProjectSettings({
          defaultRegistry: "test",
          sources: [{ name: "test", type: "registry", location: server.url }],
        });
        const login = (...options: string[]) =>
          fixture.run([
            "login",
            "--registry",
            "test",
            "--device-code",
            "--json",
            "--non-interactive",
            ...options,
          ]);
        const codeCount = () =>
          server.requests().filter((r) => r.pathname === "/v1/auth/device/code").length;
        const first = await login("--new-account");
        expect(first.exitCode, first.stdout + first.stderr).toBe(13);
        expect(JSON.parse(first.stdout)).toMatchObject({ outcome: "pending-human" });
        expect(first.stdout).not.toContain("Sign up");
        expect(codeCount()).toBe(1);
        const repeated = await login();
        expect(repeated.exitCode, repeated.stdout + repeated.stderr).toBe(13);
        expect(codeCount()).toBe(1);
        const restarted = await login("--restart");
        expect(restarted.exitCode, restarted.stdout + restarted.stderr).toBe(13);
        expect(codeCount()).toBe(2);
        server.setOutcome("approved");
        const signedIn = await login("--wait-for-human", "5");
        expect(signedIn.exitCode, signedIn.stdout + signedIn.stderr).toBe(0);
        expect(codeCount()).toBe(2);
        const retained = await login();
        expect(retained.exitCode, retained.stdout + retained.stderr).toBe(0);
        expect(codeCount()).toBe(2);
        expect(JSON.parse(retained.stdout)).toMatchObject({ outcome: "no-op" });
        const replaced = await login("--yes", "--wait-for-human", "5");
        expect(replaced.exitCode, replaced.stdout + replaced.stderr).toBe(0);
        expect(codeCount()).toBe(3);
        expect(JSON.parse(replaced.stdout)).toMatchObject({ outcome: "applied" });
      });
    }).pipe(Effect.scoped),
  90_000,
);

it.live(
  "follows the returned token cursor and requests exactly the selected page",
  () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.acquireRelease(
        Effect.sync(makeEnvironmentProcessFixture),
        (value) => Effect.sync(value.cleanup),
      );
      const secondId = "tok_01h455vb4pexka56gq5w2r7cpd";
      const server = yield* Effect.acquireRelease(
        startDeviceAuthServer("approved", [secondId]),
        (value) => value.close.pipe(Effect.orDie),
      );
      yield* Effect.promise(async () => {
        fixture.writeProjectSettings({
          defaultRegistry: "test",
          sources: [{ name: "test", type: "registry", location: server.url }],
        });
        const login = await fixture.run([
          "login",
          "--registry",
          "test",
          "--device-code",
          "--wait-for-human",
          "5",
          "--json",
          "--non-interactive",
        ]);
        expect(login.exitCode, login.stdout + login.stderr).toBe(0);
        const run = (...extra: string[]) =>
          fixture.run([
            "token",
            "list",
            "--registry",
            server.url,
            "--limit",
            "1",
            ...extra,
            "--json",
            "--non-interactive",
          ]);
        const first = await run();
        expect(first.exitCode, first.stdout + first.stderr).toBe(0);
        const page = JSON.parse(first.stdout);
        expect(page).toMatchObject({
          result: {
            items: [{ id: server.seededTokenId }],
            cursor: server.seededTokenId,
            hasMore: true,
          },
        });
        const second = await run("--cursor", server.seededTokenId);
        expect(second.exitCode, second.stdout + second.stderr).toBe(0);
        expect(JSON.parse(second.stdout)).toMatchObject({
          result: { items: [{ id: secondId }], cursor: null, hasMore: false },
        });
        expect(
          server
            .requests()
            .filter((r) => r.pathname === "/v1/tokens")
            .map((r) => r.query),
        ).toEqual([{ limit: "1" }, { limit: "1", cursor: server.seededTokenId }]);
      });
    }).pipe(Effect.scoped),
  60_000,
);
