import { emitDocument, writeResult, Output } from "../../screen/index.js";
/**
 * `axm lint` rendering.
 *
 * The lint run itself — input admission, fact gathering, evaluation, and the
 * machine document — belongs to `@agentxm/workspace-features/linting`. What is left here
 * is the adapter's own work: wrap the feature's document in the machine
 * envelope, render the human findings ledger on stdout at the requested
 * verbosity, and translate the severity verdict into a process exit code.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { currentProjectName } from "../../project-name.js";
import * as Effect from "effect/Effect";

import {
  LintJsonDocumentSchema,
  LintWorkspace,
  type LintSelection,
  type LintWorkspaceResult,
} from "@agentxm/workspace-features/linting";

import type { OperationMode } from "@agentxm/workspace-kernel/operations";
import { ExitCode } from "../../app-error/index.js";

import { Verbosity } from "../../cli-flags/index.js";
import { lintFailureToAppError } from "../../feature-errors.js";
import { selectedDirectory } from "../shared/scoped-command.js";
import { lintDoc } from "./view.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import type { ResultVerdict } from "../../cli-runtime/result-completion.js";
import { toLintHumanFindings } from "./human-findings.js";

export interface HandleLintArgs {
  readonly selection: LintSelection;
  readonly workspace?: string | undefined;
  readonly strict: boolean;
  readonly mode: OperationMode;
}

/** Findings are lint's primary result, so the ledger goes to stdout whole. */
const emitHumanOutput = (args: {
  readonly result: LintWorkspaceResult;
  readonly selection: LintSelection;
  readonly workspace?: string | undefined;
  readonly exitCode: number;
}) =>
  Effect.gen(function* () {
    const screen = yield* Output;
    const verbosity = yield* Verbosity;
    const { summary, repaired } = args.result;
    yield* writeResult(
      screen,
      lintDoc({
        findings: toLintHumanFindings(summary.findings),
        directory: yield* selectedDirectory,
        recoverBundledSkill:
          args.result.document.axmSkillCompatibility?.reasonCode === "axm-skill-missing" &&
          args.result.document.axmSkillCompatibility.recovery.action === "install-bundled-skill",
        repaired: toLintHumanFindings(repaired),
        counts: summary.counts,
        driftBanner: summary.driftBanner,
        fix: args.selection.fix && args.result.document.normalization === undefined,
        normalization: args.result.document.normalization?.changes,
        scope: args.selection.scope,
        staged: args.selection.input.view === "git-index",
        workspace: args.workspace,
        project: yield* currentProjectName,
        exitCode: args.exitCode,
        verbosity: verbosity.level,
      }),
    );
  });

export const handleLint = Effect.fn("Lint.handle")(function* (args: HandleLintArgs) {
  const { mode } = args;
  const decide = (result: LintWorkspaceResult): ResultVerdict => ({
    outcome:
      mode === "query"
        ? "completed"
        : mode === "preview"
          ? "previewed"
          : result.repaired.length > 0
            ? "applied"
            : "no-op",
    exitCode: result.outcome === "fail" ? ExitCode.Issues : ExitCode.Success,
    ...(result.outcome !== "fail"
      ? {}
      : {
          failure: {
            code: "issues",
            phase: "command",
            kind: "lint.findings",
            operation: "lint.evaluate",
            handled: true,
          },
        }),
  });
  const result = yield* withLiveOperation(
    { name: "Evaluate workspace findings", mode },
    (mode !== "query"
      ? LintWorkspace.fix(args.selection, { strict: args.strict, preview: mode === "preview" })
      : LintWorkspace.query(args.selection, { strict: args.strict })
    ).pipe(Effect.mapError(lintFailureToAppError)),
    decide,
  );

  const screen = yield* Output;
  const outcome = yield* emitDocument(screen, result.document, LintJsonDocumentSchema);
  if (!screen.machine) {
    yield* emitHumanOutput({
      result,
      selection: args.selection,
      workspace: args.workspace,
      exitCode: outcome.exitCode,
    });
  }

  return outcome;
});
