import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  ReleaseCommandFailed,
  captureReleaseCommand,
  runReleaseCommand,
} from "./release-process.js";

describe("installed release process boundary", () => {
  it.live.skipIf(process.platform === "win32")("distinguishes a signal from a nonzero exit", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        captureReleaseCommand(process.execPath, ["-e", "process.kill(process.pid, 'SIGTERM')"]),
      );
      expect(failure).toMatchObject({
        _tag: "ReleaseCommandFailed",
        status: { _tag: "Signaled", signal: "SIGTERM" },
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.live("captures output and rejects nonzero exit status without accepting partial output", () =>
    Effect.gen(function* () {
      expect(
        yield* captureReleaseCommand(process.execPath, [
          "-e",
          "process.stdout.write('observed\\n')",
        ]),
      ).toBe("observed");
      const failure = yield* Effect.flip(
        captureReleaseCommand(process.execPath, [
          "-e",
          "process.stdout.write('partial'); process.exitCode = 7",
        ]),
      );
      expect(failure).toBeInstanceOf(ReleaseCommandFailed);
      expect(failure).toMatchObject({
        _tag: "ReleaseCommandFailed",
        status: { _tag: "Exited", code: 7 },
      });
      expect(
        yield* Effect.flip(runReleaseCommand(process.execPath, ["-e", "process.exitCode = 9"])),
      ).toMatchObject({ _tag: "ReleaseCommandFailed", status: { _tag: "Exited", code: 9 } });
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
