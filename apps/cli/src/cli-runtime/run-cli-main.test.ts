import { afterEach, beforeEach, describe, expect, it, vi } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { ExitCode, makeAppError } from "../app-error/index.js";
import { processOutcome } from "./process-outcome.js";
import { runCliMain } from "./run-cli-main.js";

class ExitCalled extends Error {
  readonly code: number;

  constructor(code: number) {
    super(`process.exit(${code})`);
    this.code = code;
  }
}

describe("runCliMain", () => {
  let stdoutWrites: Array<string>;
  let stderrWrites: Array<string>;

  beforeEach(() => {
    stdoutWrites = [];
    stderrWrites = [];
    vi.spyOn(process.stdout, "write").mockImplementation((...args: Array<unknown>) => {
      stdoutWrites.push(String(args[0]));
      const callback = args.find(
        (arg): arg is (error?: Error | null) => void => typeof arg === "function",
      );
      callback?.();
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((...args: Array<unknown>) => {
      stderrWrites.push(String(args[0]));
      const callback = args.find(
        (arg): arg is (error?: Error | null) => void => typeof arg === "function",
      );
      callback?.();
      return true;
    });
    vi.spyOn(process, "exit").mockImplementation((code) => {
      throw new ExitCalled(typeof code === "number" ? code : 0);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders bootstrap failures through a machine Output", async () => {
    await expect(
      runCliMain(
        () => Effect.fail(makeAppError({ code: "usage", detail: "Missing required flag" })),
        { args: ["token", "list", "--json"] },
      ),
    ).rejects.toMatchObject({ code: ExitCode.Usage });

    expect(JSON.parse(stdoutWrites.join(""))).toMatchObject({
      ok: false,
      code: "usage",
      detail: "Missing required flag",
    });
  });

  it("preserves a semantic exit without adding output", async () => {
    await expect(
      runCliMain(() => Effect.succeed(processOutcome(ExitCode.Issues)), {
        args: ["lint", "--json"],
      }),
    ).rejects.toMatchObject({ code: ExitCode.Issues });
    expect(stdoutWrites).toEqual([]);
    expect(stderrWrites).toEqual([]);
  });
});
