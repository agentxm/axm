/**
 * Run diagnostic benchmarks.
 *
 * Benchmarks produce trend evidence for comparison and optimization. They
 * never contribute a behavioral pass count and never satisfy a
 * specification; a required measurable bound belongs to a performance
 * specification instead.
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as ChildProcess from "effect/process/ChildProcess";
import { VerificationFailed } from "./verification-process.js";

const run = Effect.gen(function* () {
  const path = yield* Path.Path;
  const fs = yield* FileSystem.FileSystem;
  const repoRoot = path.resolve(import.meta.dirname, "..");
  const suite = yield* Config.String("AXM_BENCHMARK_SUITE").pipe(Config.withDefault("all"));
  if (suite === "observability") {
    const { runObservabilityBenchmark } = yield* Effect.tryPromise({
      try: () => import("../benchmarks/observability.js"),
      catch: (cause) =>
        new VerificationFailed({ detail: "Cannot load the observability benchmark.", cause }),
    });
    return yield* runObservabilityBenchmark(repoRoot);
  }
  if (suite !== "all")
    return yield* new VerificationFailed({
      detail: "AXM_BENCHMARK_SUITE must be all or observability.",
    });
  const root = path.join(repoRoot, "benchmarks");
  if (!(yield* fs.exists(root)) || (yield* fs.glob("**/*.bench.ts", { root })).length === 0) return;
  const child = yield* ChildProcess.make(
    "pnpm",
    ["exec", "vitest", "bench", "--run", "--dir", "benchmarks"],
    {
      cwd: repoRoot,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      forceKillAfter: "5 seconds",
    },
  );
  const status = yield* child.exitStatus;
  process.exitCode = status._tag === "Exited" ? status.code : 1;
});

NodeRuntime.runMain(
  run.pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])),
);
