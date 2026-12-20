import * as NodeServices from "@effect/platform-node/NodeServices";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { ptyIsSupported, replayPtyRun, runUnderPtyEffect } from "@agentxm/test-support/pty";

const fixturePath = fileURLToPath(
  new URL("../test-support/screen-frame-subject.ts", import.meta.url),
);
// Bun resolves workspace packages from source, so the run waits on no build.
const subject = { runtime: "binary", path: "bun" } as const;
const subjectArgs = ["--conditions=axm-source", fixturePath, "question"];
const env = {
  PATH: process.env["PATH"] ?? "/usr/bin:/bin",
  TERM: "xterm-256color",
  CI: "",
  NO_COLOR: "1",
};

const expectHistory = (text: string) => {
  const normalized = text.replace(/\s+/gu, " ");
  let previous = -1;
  for (let index = 0; index < 16; index += 1) {
    const position = normalized.indexOf(`Committed context ${index}`);
    expect(position, normalized).toBeGreaterThan(previous);
    previous = position;
  }
  expect(normalized).toContain("warning stayed whole");
  expect(normalized).not.toContain("Finished checking sources");
  expect(normalized).toContain("Frame result complete");
};

describe.skipIf(!ptyIsSupported)("screen history under a real pseudo-terminal", () => {
  it.live("preserves history and hands back input on cancellation after resize", () =>
    Effect.gen(function* () {
      const result = yield* runUnderPtyEffect(subject, subjectArgs, {
        columns: 100,
        rows: 24,
        env,
        actions: [
          { awaiting: "Keep these changes?" },
          { resize: { columns: 60, rows: 20 } },
          { send: "\u0003" },
        ],
      });
      expect(
        result.actions.every((step) => step.matched),
        result.transcript,
      ).toBe(true);
      expect(result.exitCode, result.transcript).toBe(0);
      expect(result.rawModeRestored).toBe(true);
      expect(result.cursorRestored).toBe(true);
      const text = (yield* replayPtyRun(result, 100, 24)).final;
      expectHistory(text);
      expect(text.replace(/\s+/gu, " ")).toContain("Keep these changes?");
      expect(text.replace(/\s+/gu, " ")).toContain("Cancelled.");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
