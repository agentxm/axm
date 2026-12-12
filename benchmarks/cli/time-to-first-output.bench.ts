/**
 * Time-to-first-output diagnostic benchmark.
 *
 * Measures the wall-clock delay between spawning the built CLI and the first
 * byte written to either standard stream. This is trend evidence for the
 * latency budget stated in `docs/architecture/commands/terminal-design.md`;
 * it never contributes a behavioral pass.
 *
 * Run through the repository route: `pnpm bench` (the built CLI must exist:
 * `pnpm exec nx run cli:build`).
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as path from "node:path";
import { test } from "vitest";
import { MeasurementError, measureProcess } from "../measure-process.js";

const cliPath = path.resolve(import.meta.dirname, "../../apps/cli/dist/src/main.js");

test("time to first output", { timeout: 120_000 }, ({ bench, signal }) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      if (!(yield* fs.exists(cliPath))) {
        return yield* new MeasurementError({
          message: `Built CLI missing at ${cliPath}. Run pnpm exec nx run cli:build first.`,
        });
      }
      const cwd = yield* fs.makeTempDirectoryScoped({ prefix: "axm-bench-" });
      yield* fs.writeFileString(path.join(cwd, "axm.json"), '{"agents":[]}\n');
      const { FORCE_COLOR: _forceColor, ...parentEnv } = process.env;
      const sample = (...args: string[]) =>
        bench(`axm ${args.join(" ")}`, () =>
          Effect.runPromise(
            Effect.gen(function* () {
              const { firstByteMs } = yield* measureProcess({
                command: "bun",
                args: ["run", cliPath, ...args],
                cwd,
                env: { ...parentEnv, CI: "", NO_COLOR: "1", AXM_TELEMETRY: "0" },
                timeoutMillis: 10_000,
              });
              if (firstByteMs === undefined)
                return yield* new MeasurementError({
                  message: `axm ${args.join(" ")} exited without output`,
                });
              // Exclude pipe drainage and child teardown from the reported latency.
              return { overriddenDuration: firstByteMs };
            }),
            { signal },
          ),
        );
      yield* Effect.tryPromise(() =>
        bench.compare(
          sample("--version"),
          sample("skills", "list"),
          sample("skills", "list", "--json"),
          { iterations: 10, warmupIterations: 2 },
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeFileSystem.layer)),
  ),
);
