/**
 * The axm artifact under a pseudo-terminal.
 *
 * `@agentxm/test-support/pty` runs any command under a real terminal; this
 * suite runs the artifact `cli-artifact.ts` selects, with the isolated home
 * and environment every other case gets.
 */

import { isolatedCliEnvironment } from "@agentxm/client-e2e-utils";
import { runInTestScope } from "./test-support/fixture-process.js";
import {
  runUnderPtyEffect,
  type PtyRunOptions,
  type PtyRunResult,
} from "@agentxm/test-support/pty";

import { cliArtifact } from "./cli-artifact.js";

/**
 * Run the axm artifact under a pseudo-terminal with an isolated home, no CI
 * marker, and no colour, matching what the piped runner gives every other
 * case in this suite. The home and the workspace are both required: a command
 * that writes must not reach this repository because a caller left one out.
 */
export const runCliUnderPty = (
  args: ReadonlyArray<string>,
  options: PtyRunOptions & { readonly home: string; readonly cwd: string },
): Promise<PtyRunResult> => {
  const { home, env, ...rest } = options;
  return runInTestScope(
    runUnderPtyEffect(cliArtifact, args, {
      ...rest,
      env: {
        ...isolatedCliEnvironment({ HOME: home, AXM_USER_HOME: home }),
        // PTY scenarios can opt back into color to exercise the interactive UI.
        TERM: "xterm-256color",
        ...env,
      },
    }),
  );
};
