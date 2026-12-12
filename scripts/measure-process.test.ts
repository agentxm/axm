import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Schedule from "effect/Schedule";
import { measureProcess } from "../benchmarks/measure-process.js";

const command = (cwd: string, source: string) => ({
  command: process.execPath,
  cwd,
  args: ["-e", source],
  env: process.env,
  timeoutMillis: 10000,
});

describe("benchmark process measurement", () => {
  it.live("retains both raw pipes and records exit before close for a failed trial", () =>
    Effect.gen(function* () {
      const observation = yield* measureProcess(
        command(
          process.cwd(),
          "process.stdout.write(Buffer.from([255, 0])); process.stderr.write('reason'); process.exitCode=9;",
        ),
      );
      expect(observation.code).toBe(9);
      expect(observation.stdout).toEqual(Buffer.from([255, 0]));
      expect(observation.stderr.toString()).toBe("reason");
      expect(observation.firstByteMs).toBeGreaterThanOrEqual(0);
      expect(observation.firstByteMs).toBeLessThanOrEqual(observation.closeMs);
      expect(observation.exitMs).toBeGreaterThanOrEqual(0);
      expect(observation.closeMs).toBeGreaterThanOrEqual(observation.exitMs);
    }),
  );

  it.live("distinguishes a silent process from a first byte on stderr", () =>
    Effect.gen(function* () {
      const silent = yield* measureProcess(command(process.cwd(), ""));
      expect(silent.firstByteMs).toBeUndefined();
      const noisy = yield* measureProcess(command(process.cwd(), "process.stderr.write('first')"));
      expect(noisy.firstByteMs).toBeGreaterThanOrEqual(0);
    }),
  );

  it.live("waits for process termination and evidence retention on cancellation", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const cwd = yield* fs.makeTempDirectoryScoped();
      const retained = yield* Deferred.make<string>();
      const trial = yield* Effect.forkChild(
        measureProcess({
          ...command(
            cwd,
            "setInterval(() => {}, 1000); process.stdout.write('ready', () => require('node:fs').writeFileSync('pid', String(process.pid)))",
          ),
          retain: ({ stdout }) => Deferred.succeed(retained, stdout.toString()).pipe(Effect.asVoid),
        }),
      );
      const pid = Number(
        yield* fs
          .readFileString(cwd + "/pid")
          .pipe(Effect.retry({ schedule: Schedule.spaced("10 millis"), times: 500 })),
      );
      yield* Fiber.interrupt(trial);
      expect(yield* Deferred.isDone(retained)).toBe(true);
      expect(yield* Deferred.await(retained)).toBe("ready");
      expect(() => process.kill(pid, 0)).toThrow();
    }).pipe(Effect.scoped, Effect.provide(NodeFileSystem.layer)),
  );

  it.live("reports a deadline as a failure after closing the child", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        measureProcess({
          ...command(process.cwd(), "setInterval(() => {}, 1000)"),
          timeoutMillis: 50,
        }),
      );
      expect(failure.message).toContain("deadline");
    }),
  );
});
