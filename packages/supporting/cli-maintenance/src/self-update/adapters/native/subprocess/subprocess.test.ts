import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { sanitizeExternalOutput, Subprocess, SubprocessLive } from "./subprocess.js";

const testLayer = SubprocessLive.pipe(Layer.provide(NodeServices.layer));

describe("sanitizeExternalOutput", () => {
  it("strips ANSI and control injection while preserving newline and tab", () => {
    const result = sanitizeExternalOutput("\u001b[31mred\u001b[0m\u0000ok\nnext\tcell\u009b31m");
    expect(result.value).toBe("redok\nnext\tcell");
  });

  it("redacts URL credentials and authorization tokens", () => {
    const result = sanitizeExternalOutput(
      "https://alice:password@example.test Bearer abc.def.ghi token=super-secret",
    );
    expect(result.value).not.toContain("password");
    expect(result.value).not.toContain("abc.def.ghi");
    expect(result.value).not.toContain("super-secret");
    expect(result.value).toContain("[REDACTED]");
  });

  it("redacts registry, GitHub, and package-manager tokens a tool echoes", () => {
    const echoed = [
      "axms_0123456789abcdefghijklmn",
      "ghp_0123456789abcdefghijklmn",
      "npm_0123456789abcdefghij",
      "https://registry.example.test/?token=query-secret",
    ];
    const result = sanitizeExternalOutput(echoed.join("\n"));
    for (const secret of ["axms_0123", "ghp_0123", "npm_0123", "query-secret"]) {
      expect(result.value).not.toContain(secret);
    }
  });

  it.live("closes stdin and drains oversized channels without retaining partial evidence", () =>
    Effect.gen(function* () {
      const subprocess = yield* Subprocess;
      const result = yield* subprocess.run(process.execPath, [
        "-e",
        `process.stdin.on('end', () => {
          process.stdout.write('a'.repeat(1024 * 1024))
          process.stderr.write('b'.repeat(1024 * 1024))
        }).resume()`,
      ]);
      expect(result).toMatchObject({
        executionState: "exited",
        exitCode: 0,
        stdout: "",
        stderr: "",
        stdoutTruncated: true,
        stderrTruncated: true,
      });
    }).pipe(Effect.provide(testLayer)),
  );

  if (process.platform !== "win32") {
    it.live("reports a signaled child separately from a timeout", () =>
      Effect.gen(function* () {
        const subprocess = yield* Subprocess;
        const result = yield* subprocess.run(process.execPath, [
          "-e",
          "process.kill(process.pid, 'SIGTERM')",
        ]);
        expect(result).toMatchObject({
          executionState: "exited",
          exitCode: null,
          stderr: "Terminated by SIGTERM",
        });
      }).pipe(Effect.provide(testLayer)),
    );
  }

  it.live("distinguishes exited, not-started, and timed-out commands", () =>
    Effect.gen(function* () {
      const subprocess = yield* Subprocess;
      const exited = yield* subprocess.run(process.execPath, ["-e", "process.stdout.write('ok')"]);
      const notStarted = yield* subprocess.run("axm-command-that-does-not-exist", []);
      const timedOut = yield* subprocess.run(
        process.execPath,
        ["-e", "setTimeout(() => undefined, 1000)"],
        { timeoutMs: 5 },
      );

      expect(exited).toMatchObject({
        executionState: "exited",
        exitCode: 0,
        stdout: "ok",
      });
      expect(notStarted).toMatchObject({
        executionState: "not-started",
        exitCode: null,
      });
      expect(timedOut).toMatchObject({
        executionState: "timed-out",
        exitCode: null,
      });
    }).pipe(Effect.provide(testLayer)),
  );
});
