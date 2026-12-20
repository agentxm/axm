import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { readCommandText, runScriptCommand } from "./command-output.js";
import { runVerificationCommand, VerificationCommandFailed } from "./verification-process.js";

describe("verification process ownership", () => {
  it.effect("fails a nonzero exit with its diagnostics", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runVerificationCommand(
          ChildProcess.make(process.execPath, [
            "-e",
            "process.stdout.write('partial'); process.stderr.write('failed'); process.exitCode = 7",
          ]),
        ),
      );
      expect(failure).toBeInstanceOf(VerificationCommandFailed);
      expect(failure).toMatchObject({
        status: { _tag: "Exited", code: 7 },
        stdout: "partial",
        stderr: "failed",
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("counts raw bytes across a split UTF-8 character before decoding", () =>
    Effect.gen(function* () {
      const bytes = new TextEncoder().encode("a€");
      const output = Stream.make(bytes.slice(0, 2), bytes.slice(2));
      expect(yield* readCommandText(output, "stdout", 4)).toBe("a€");
      expect(yield* Effect.flip(readCommandText(output, "stdout", 3))).toMatchObject({
        _tag: "CommandOutputTooLarge",
        channel: "stdout",
        limit: 3,
      });
    }),
  );

  it.live("stops a child that ignores termination when a pipe overflows", () =>
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const started = yield* Deferred.make<ChildProcessSpawner.ChildProcessHandle>();
      const observed = ChildProcessSpawner.make((command) =>
        spawner.spawn(command).pipe(Effect.tap((child) => Deferred.succeed(started, child))),
      );
      const command = ChildProcess.make(process.execPath, [
        "-e",
        "process.on('SIGTERM', () => {}); setTimeout(() => process.exit(1), 5000); process.stderr.write('overflow')",
      ]);
      const failure = yield* Effect.flip(runScriptCommand(observed, command, 4));
      expect(failure).toMatchObject({ _tag: "CommandOutputTooLarge", channel: "stderr" });
      const child = yield* Deferred.await(started);
      expect(yield* child.isRunning).toBe(false);
      if (process.platform !== "win32")
        expect(yield* child.exitStatus).toEqual({ _tag: "Signaled", signal: "SIGKILL" });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.live("drains both output pipes before returning a successful command", () =>
    Effect.gen(function* () {
      const output = yield* runVerificationCommand(
        ChildProcess.make(process.execPath, [
          "-e",
          "process.stdout.write('a'.repeat(1048576)); process.stderr.write('b'.repeat(1048576))",
        ]),
      );
      expect(output.stdout).toBe("a".repeat(1048576));
      expect(output.stderr).toBe("b".repeat(1048576));
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("returns standard output bytes that are not valid UTF-8 unchanged", () =>
    Effect.gen(function* () {
      const output = yield* runVerificationCommand(
        ChildProcess.make(process.execPath, [
          "-e",
          "process.stdout.write(Buffer.from([0xff, 0x00, 0xe2, 0x82]))",
        ]),
      );
      expect([...output.stdoutBytes]).toEqual([0xff, 0x00, 0xe2, 0x82]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.live("terminates its child before interruption completes", () =>
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const started = yield* Deferred.make<ChildProcessSpawner.ChildProcessHandle>();
      const observed = ChildProcessSpawner.make((command) =>
        spawner.spawn(command).pipe(Effect.tap((child) => Deferred.succeed(started, child))),
      );
      const fiber = yield* Effect.forkChild(
        runVerificationCommand(
          ChildProcess.make(process.execPath, ["-e", "setInterval(() => {}, 1000)"]),
        ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, observed)),
      );
      const child = yield* Deferred.await(started);
      yield* Fiber.interrupt(fiber);
      expect(yield* child.isRunning).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
