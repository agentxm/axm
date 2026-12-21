import { axmBooleanEnabled } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { probeFlag } from "../test-support/parser-probe.js";
import { resolveVerbosityLevel } from "./resolve-verbosity.js";

interface DetailCase {
  readonly label: string;
  readonly flags: ReadonlyArray<string>;
  readonly env: NodeJS.ProcessEnv;
  readonly detail: "ordinary" | "quiet" | "verbose" | "debug";
}

const cases = [
  { label: "ordinary default", flags: [], env: {}, detail: "ordinary" },
  { label: "verbose long flag", flags: ["--verbose"], env: {}, detail: "verbose" },
  { label: "verbose short flag", flags: ["-v"], env: {}, detail: "verbose" },
  { label: "debug flag", flags: ["--debug"], env: {}, detail: "debug" },
  { label: "quiet long flag", flags: ["--quiet"], env: {}, detail: "quiet" },
  { label: "quiet short flag", flags: ["-q"], env: {}, detail: "quiet" },
  { label: "verbose numeric environment", flags: [], env: { AXM_VERBOSE: "1" }, detail: "verbose" },
  { label: "verbose true environment", flags: [], env: { AXM_VERBOSE: "true" }, detail: "verbose" },
  { label: "debug numeric environment", flags: [], env: { AXM_DEBUG: "1" }, detail: "debug" },
  { label: "debug true environment", flags: [], env: { AXM_DEBUG: "true" }, detail: "debug" },
  { label: "debug before verbose flag", flags: ["--debug", "--verbose"], env: {}, detail: "debug" },
  { label: "debug after verbose flag", flags: ["--verbose", "--debug"], env: {}, detail: "debug" },
  {
    label: "debug environment over verbose flag",
    flags: ["-v"],
    env: { AXM_DEBUG: "1" },
    detail: "debug",
  },
  {
    label: "debug flag over verbose environment",
    flags: ["--debug"],
    env: { AXM_VERBOSE: "true" },
    detail: "debug",
  },
  {
    label: "debug environment over verbose environment",
    flags: [],
    env: { AXM_VERBOSE: "1", AXM_DEBUG: "true" },
    detail: "debug",
  },
  {
    label: "quiet before every diagnostic request",
    flags: ["--quiet", "--verbose", "--debug"],
    env: { AXM_VERBOSE: "true", AXM_DEBUG: "1" },
    detail: "quiet",
  },
  {
    label: "quiet after every diagnostic request",
    flags: ["--debug", "--verbose", "-q"],
    env: { AXM_VERBOSE: "1", AXM_DEBUG: "true" },
    detail: "quiet",
  },
  {
    label: "quiet overrides environment-only requests",
    flags: ["--quiet"],
    env: { AXM_VERBOSE: "true", AXM_DEBUG: "true" },
    detail: "quiet",
  },
  ...["", "0", "false", "TRUE", "yes", " true"].map((value) => ({
    label: `disabled environment ${JSON.stringify(value)}`,
    flags: [],
    env: { AXM_VERBOSE: value, AXM_DEBUG: value },
    detail: "ordinary" as const,
  })),
] satisfies ReadonlyArray<DetailCase>;

/** The parsed request one row's flags and environment amount to. */
const requestOf = (row: DetailCase) => ({
  flagQuiet: row.flags.includes("--quiet") || row.flags.includes("-q"),
  flagDebug: row.flags.includes("--debug"),
  flagVerbose: row.flags.includes("--verbose") || row.flags.includes("-v"),
  envDebug: axmBooleanEnabled(row.env["AXM_DEBUG"]),
  envVerbose: axmBooleanEnabled(row.env["AXM_VERBOSE"]),
});

const expectedLevel = {
  ordinary: "normal",
  quiet: "quiet",
  verbose: "verbose",
  debug: "debug",
} as const;

describe("Diagnostic control grammar", () => {
  it.effect.each(["--quiet", "-q", "--verbose", "-v", "--debug"])(
    "the registered parser admits %s on a command invocation",
    (flag) =>
      Effect.gen(function* () {
        expect(yield* probeFlag(["list"], flag)).toBe("accepted");
      }),
  );
});

describe("Diagnostic request precedence", () => {
  it.each(cases)("$label selects the corresponding error detail", (row) => {
    expect(resolveVerbosityLevel(requestOf(row))).toBe(expectedLevel[row.detail]);
  });
});
