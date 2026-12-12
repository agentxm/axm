/**
 * Verify that authored sources contain no forbidden C0 control bytes, that
 * production AXM environment literals are classified, and that test and
 * specification files follow the rules discovery relies on.
 *
 * A raw control byte (for example a literal NUL) makes a file invisible to
 * grep-based checks while it still compiles, so hygiene failures here are
 * failures of every other automated check's coverage.
 *
 * Usage:
 *   bun verify-source-hygiene.ts
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import { VerificationFailed } from "./verification-process.js";
import {
  findAxmEnvironmentContractViolations,
  findSourceHygieneViolations,
  findTestTaxonomyViolations,
  formatAxmEnvironmentContractViolation,
  formatTestTaxonomyViolation,
  formatViolation,
} from "./verify-source-hygiene-lib.js";
import { readWorkspace } from "./workspace-discovery.js";

const verify = Effect.gen(function* () {
  const workspace = yield* readWorkspace;
  const inspect = <A>(check: () => A) =>
    Effect.try({
      try: check,
      catch: (cause) =>
        new VerificationFailed({ detail: "Cannot inspect workspace sources.", cause }),
    });
  const violations = yield* inspect(() => findSourceHygieneViolations(workspace));
  const environment = yield* inspect(() => findAxmEnvironmentContractViolations(workspace));
  const taxonomy = yield* inspect(() => findTestTaxonomyViolations(workspace));
  const issues = [
    ...(violations.length
      ? ["Source hygiene violations found:", ...violations.map(formatViolation)]
      : []),
    ...(environment.length
      ? [
          "AXM environment contract violations found:",
          ...environment.map(formatAxmEnvironmentContractViolation),
        ]
      : []),
    ...(taxonomy.length
      ? ["Test taxonomy violations found:", ...taxonomy.map(formatTestTaxonomyViolation)]
      : []),
  ];
  if (issues.length) return yield* new VerificationFailed({ detail: issues.join("\n") });
  yield* Console.log("Verified authored sources contain no forbidden control bytes.");
  yield* Console.log(
    "Verified production AXM environment literals have classified reference rows.",
  );
  yield* Console.log("Verified test and specification filenames follow the discovery rules.");
});

NodeRuntime.runMain(verify);
