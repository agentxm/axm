import { createHash } from "node:crypto";
import { join } from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PlatformError from "effect/PlatformError";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { runTraceInspection } from "./trace-inspect.js";

const traceId = "0123456789abcdef0123456789abcdef";
const spanId = "0123456789abcdef";
const receipt = {
  schemaVersion: 2,
  service: "axm",
  traceId,
  spanId,
  mode: "summary",
  detailSelection: { kinds: [], phase: null },
  commandRoute: "unresolved",
  build: {
    version: "0.51.0",
    revision: "1".repeat(40),
    dirty: false,
    execution: "source",
    runtime: "bun",
    runtimeVersion: "1.4.4",
  },
  timings: {
    startupMillis: 2,
    executionMillis: 12,
    runtimeElapsedAtExecutionEndMillis: 14,
    exportFinalizationMillis: 3,
  },
  producerComplete: true,
  retainedSpanCount: 1,
  spanIdsSha256: createHash("sha256").update(spanId).digest("hex"),
  aggregateEventCount: 0,
  aggregateEventsSha256: createHash("sha256").update("").digest("hex"),
  droppedAggregateEventCount: 0,
  droppedSpanCount: 0,
  unrecognizedSpanCount: 0,
  unrecognizedAttributeCount: 0,
  summaryOverflowCount: 0,
};
const tree = {
  traceId,
  complete: true,
  root: {
    type: "span",
    spanId,
    message: "axm.cli.invocation",
    elapsedMs: 12,
    columns: {
      "@Properties": { axm: { outcome: "success", command: { route: "unresolved" } } },
      "@Resource.service.name": "axm",
      "@Resource.service.version": "0.51.0",
      "@Resource.axm.build.revision": receipt.build.revision,
      "@Resource.axm.build.dirty": receipt.build.dirty,
      "@Resource.axm.execution.kind": receipt.build.execution,
      "@Resource.process.runtime.name": receipt.build.runtime,
      "@Resource.process.runtime.version": receipt.build.runtimeVersion,
    },
  },
};

// Substitute only Seq at the child-process port; real filesystem and child streams exercise the workflow boundary.
const fixture = Effect.fnUntraced(function* (
  response: string,
  exitCode = 0,
  version = "2026.1.1+fixture",
  stderr = "PRIVATE_QUERY_KEY",
) {
  const fs = yield* FileSystem.FileSystem;
  const realSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-trace-inspect-" });
  const receiptPath = join(directory, "receipt with spaces.json");
  yield* fs.writeFileString(receiptPath, JSON.stringify(receipt));
  const commands: Array<ChildProcess.StandardCommand> = [];
  const spawner = ChildProcessSpawner.make((command) => {
    if (command._tag !== "StandardCommand")
      return Effect.fail(
        PlatformError.badArgument({
          module: "ChildProcess",
          method: "spawn",
          description: "Unexpected pipeline",
        }),
      );
    commands.push(command);
    const isVersion = command.args.includes("version");
    return realSpawner.spawn(
      ChildProcess.make(process.execPath, [
        "-e",
        "process.stdout.write(process.argv[1]);process.stderr.write(process.argv[3]);process.exitCode=Number(process.argv[2]);",
        isVersion ? version : response,
        String(isVersion ? 0 : exitCode),
        isVersion ? "PRIVATE_QUERY_KEY" : stderr,
      ]),
    );
  });
  const files = FileSystem.make({
    ...fs,
    readFile: (path) =>
      path.endsWith("mise.toml")
        ? Effect.succeed(new TextEncoder().encode('"github:datalust/seqcli" = "2026.1.1"'))
        : fs.readFile(path),
  });
  const inspect = (args: ReadonlyArray<string> = []) =>
    runTraceInspection(["--receipt", receiptPath, ...args], {
      SEQCLI_CONNECTION_APIKEY: "PRIVATE_QUERY_KEY",
    }).pipe(
      Effect.provideService(FileSystem.FileSystem, files),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    );
  return { inspect, commands };
});

it.effect(
  "retrieves a full tree with the pinned client and keeps credentials out of arguments and output",
  () =>
    Effect.gen(function* () {
      const { inspect, commands } = yield* fixture(JSON.stringify(tree));
      const output = yield* inspect(["--span-id", spanId]);
      expect(output).toMatchObject({
        evidence: { spanIdentityVerified: true, expectations: "not-supplied" },
      });
      expect(commands).toHaveLength(2);
      expect(commands[1]?.options.env).toMatchObject({
        SEQCLI_CONNECTION_APIKEY: "PRIVATE_QUERY_KEY",
        SEQCLI_CONNECTION_SERVERURL: "http://127.0.0.1:5341",
      });
      expect(commands[1]?.options.shell).not.toBe(true);
      expect(JSON.stringify(commands.map((command) => command.args))).not.toContain(
        "PRIVATE_QUERY_KEY",
      );
      expect(JSON.stringify(output)).not.toContain("PRIVATE_QUERY_KEY");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect("keeps credentials echoed by a failing Seq client out of the failure", () =>
  Effect.gen(function* () {
    const { inspect } = yield* fixture(
      "PRIVATE_QUERY_KEY",
      2,
      "2026.1.1+fixture",
      "PRIVATE_QUERY_KEY".repeat(4096),
    );
    const failure = yield* Effect.flip(inspect());
    expect(failure).toMatchObject({ code: "seq-unavailable" });
    expect(JSON.stringify(failure)).not.toContain("PRIVATE_QUERY_KEY");
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect("rejects a remote Seq endpoint before sending it the query key", () =>
  Effect.gen(function* () {
    const rejected = yield* Effect.flip(
      runTraceInspection(["--receipt", "PRIVATE"], {
        SEQCLI_CONNECTION_SERVERURL: "https://remote.invalid",
      }),
    );
    expect(rejected).toMatchObject({ code: "invalid-arguments" });
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
