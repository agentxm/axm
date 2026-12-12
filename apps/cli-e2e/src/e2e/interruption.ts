/**
 * Only a signal delivered to a real CLI process can establish the durable
 * state observed by the next invocation.
 */
import { withoutLocalGitEnvironment } from "@agentxm/client-e2e-utils";
import type * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schedule from "effect/Schedule";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { cliArtifact } from "../cli-artifact.js";
import { runFixtureProcess, runInTestScope } from "../test-support/fixture-process.js";
import { httpFixture } from "@agentxm/client-e2e-utils/http-fixture";
import { writeDefaultRegistrySettings } from "../utils.js";

interface CliOptions {
  readonly cwd: string;
  readonly userHome: string;
  readonly env?: Readonly<Record<string, string>> | undefined;
}

const interruptedCli = <E, R>(
  args: ReadonlyArray<string>,
  options: CliOptions & {
    readonly signalWhen: Effect.Effect<unknown, E, R>;
    readonly signal: "SIGINT" | "SIGTERM";
  },
) => {
  const { FORCE_COLOR: _forceColor, ...parentEnv } = withoutLocalGitEnvironment(process.env);
  return runFixtureProcess(
    cliArtifact.runtime === "binary" ? cliArtifact.path : "bun",
    cliArtifact.runtime === "binary" ? args : ["run", cliArtifact.path, ...args],
    options.cwd,
    {
      ...parentEnv,
      ACTIONS_ID_TOKEN_REQUEST_URL: "",
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: "",
      AXM_TELEMETRY: "0",
      AXM_USER_HOME: options.userHome,
      HOME: options.userHome,
      NO_COLOR: "1",
      ...options.env,
    },
    { signal: options.signal, when: options.signalWhen },
  );
};

export const runCliUntil = <E>(
  args: ReadonlyArray<string>,
  options: CliOptions & {
    readonly signalWhen: Effect.Effect<unknown, E, NodeServices.NodeServices>;
    readonly signal: "SIGINT" | "SIGTERM";
  },
) => runInTestScope(interruptedCli(args, options));

/** Observe the waiting publisher's prepared owner before signalling it. */
export const waitForPublicationWaiter = (directory: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const entries = yield* fs.readDirectory(directory);
    for (const name of entries) {
      if (
        name.startsWith(".publication-") &&
        (yield* fs.exists(path.join(directory, name, "owner.json")))
      )
        return true;
    }
    return false;
  }).pipe(
    Effect.repeat({ schedule: Schedule.spaced("10 millis"), until: (found) => found }),
    Effect.timeout("10 seconds"),
  );

/** Hold the first registry request open and interrupt before any write. */
export const interruptOnFirstRegistryRequest = (args: ReadonlyArray<string>, options: CliOptions) =>
  runInTestScope(
    Effect.gen(function* () {
      const registryRequest = yield* Deferred.make<void>();
      const server = http.createServer(() => Deferred.doneUnsafe(registryRequest, Effect.void));
      const url = yield* httpFixture(server);
      const settingsPath = path.join(options.cwd, "axm.json");
      yield* Effect.acquireRelease(
        Effect.sync(() =>
          fs.existsSync(settingsPath) ? fs.readFileSync(settingsPath) : undefined,
        ),
        (original) =>
          Effect.sync(() => {
            if (original === undefined) fs.rmSync(settingsPath, { force: true });
            else fs.writeFileSync(settingsPath, original);
          }),
      );
      writeDefaultRegistrySettings(settingsPath, url);
      return yield* interruptedCli(args, {
        ...options,
        signalWhen: Deferred.await(registryRequest),
        signal: "SIGINT",
      });
    }),
  );
