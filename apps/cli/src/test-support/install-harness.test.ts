import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { onTestFinished, vi } from "vitest";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

import { makeSpecWorkspace } from "./install-harness.js";

it.effect("captures a fixture-owned user home instead of ambient developer state", () =>
  Effect.gen(function* () {
    const externalHome = fs.mkdtempSync(path.join(os.tmpdir(), "axm-external-home-"));
    onTestFinished(() => fs.rmSync(externalHome, { recursive: true, force: true }));
    vi.stubEnv("AXM_USER_HOME", externalHome);
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    const fixture = makeSpecWorkspace();
    onTestFinished(fixture.cleanup);

    const location = yield* WorkspaceLocation.pipe(fixture.provide);
    expect(location.userHome).not.toBe(externalHome);
    expect(fs.existsSync(location.userHome)).toBe(true);
    const capturedHome = location.userHome;
    fixture.cleanup();
    expect(fs.existsSync(capturedHome)).toBe(false);
    expect(fs.existsSync(externalHome)).toBe(true);
  }),
);
