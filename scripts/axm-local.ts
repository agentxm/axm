#!/usr/bin/env bun

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { fileURLToPath } from "node:url";

import { createAxmLocalInvocation } from "./axm-local-shared.js";

const scriptPath = fileURLToPath(import.meta.url);

const invocation = createAxmLocalInvocation({
  scriptPath,
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  env: process.env,
});

const run = Effect.gen(function* () {
  const child = yield* ChildProcess.make(invocation.command, invocation.args, {
    cwd: invocation.cwd,
    env: invocation.env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    detached: false,
    forceKillAfter: "5 seconds",
  });
  const status = yield* child.exitStatus;
  process.exitCode = status._tag === "Exited" ? status.code : 1;
});

NodeRuntime.runMain(run.pipe(Effect.scoped, Effect.provide(NodeServices.layer)));
