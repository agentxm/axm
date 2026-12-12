/**
 * Lint the bundled AXM skill through the in-flight CLI.
 *
 * Usage:
 *   bun lint-bundled-skill.ts
 *
 * Implementation of the published `axm:lint-bundled-skill` target. Under
 * docs/guides/repository-task-interface.md and the portable task-interface
 * guide it binds, this file is reached through that target, never by path —
 * that is what lets a developer reproduce the CI `extension-lint` job by
 * name.
 *
 * The CLI's diagnostics stream straight through to the caller and its exit
 * status is inspected rather than masked: a lint run that never happened must
 * never look like a clean bundled skill. `axm lint` exits 1
 * (`ExitCode.Issues`) when it ran and reported findings anywhere in the
 * workspace, so 0 and 1 are the only statuses that mean the tool did its job.
 * Any other status is a tool failure and is propagated verbatim.
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import * as Console from "effect/Console";
import * as Schema from "effect/Schema";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";
import { runScriptCommand } from "./command-output.js";
import { VerificationFailed } from "./verification-process.js";
import { fileURLToPath } from "node:url";

import { createAxmLocalInvocation } from "./axm-local-shared.js";

/**
 * Workspace-relative root of the one skill this check owns.
 *
 * This is the workspace-authored source root — the same `{workspaceRoot}/skills/axm/**`
 * that `cli:build` and `cli:generate:bundled-axm-skill` declare as inputs. Lint
 * findings report both `displayRoot` and `path` relative to the workspace root,
 * so this is the prefix they carry for this skill.
 */
const BUNDLED_SKILL_ROOT = "skills/axm";

/** `axm lint` statuses that mean the linter ran: success and `ExitCode.Issues`. */
const LINT_COMPLETED_STATUSES: ReadonlySet<number> = new Set([0, 1]);

const decodeLint = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      result: Schema.Struct({
        findings: Schema.Array(Schema.Record(Schema.String, Schema.Unknown)),
      }),
    }),
  ),
);
const locates = (finding: Readonly<Record<string, unknown>>, root: string): boolean => {
  const read = (key: string) => (typeof finding[key] === "string" ? finding[key] : "");
  return `${read("path")} ${read("displayRoot")}`.replaceAll("\\", "/").includes(root);
};

const invocation = createAxmLocalInvocation({
  scriptPath: fileURLToPath(import.meta.url),
  argv: ["lint", "--json", "--quiet", "--non-interactive"],
  cwd: process.cwd(),
  env: process.env,
});

const lint = Effect.gen(function* () {
  const { status, stdout } = yield* runScriptCommand(
    yield* ChildProcessSpawner,
    ChildProcess.make(invocation.command, invocation.args, {
      cwd: invocation.cwd,
      env: invocation.env,
      stderr: "inherit",
    }),
    16 * 1024 * 1024,
  );
  if (status._tag === "Signaled")
    return yield* new VerificationFailed({
      detail: `\`axm lint\` was terminated by signal ${status.signal}.`,
    });
  if (!LINT_COMPLETED_STATUSES.has(status.code)) {
    yield* Console.error(
      `\`axm lint\` exited with status ${status.code}; ${BUNDLED_SKILL_ROOT} was not linted.`,
    );
    process.exitCode = status.code;
    return;
  }
  const { result } = yield* decodeLint(stdout).pipe(
    Effect.mapError(
      (cause) => new VerificationFailed({ detail: "Cannot decode the axm lint result.", cause }),
    ),
  );
  const errors = result.findings.filter(
    (finding) => finding["severity"] === "error" && locates(finding, BUNDLED_SKILL_ROOT),
  );
  if (errors.length > 0) {
    for (const finding of errors) yield* Console.error(JSON.stringify(finding, null, 2));
    return yield* new VerificationFailed({
      detail: `Bundled AXM skill has ${errors.length} lint error(s).`,
    });
  }
  yield* Console.log(`Bundled AXM skill passed lint (${BUNDLED_SKILL_ROOT})`);
});

NodeRuntime.runMain(lint.pipe(Effect.provide(NodeServices.layer)));
