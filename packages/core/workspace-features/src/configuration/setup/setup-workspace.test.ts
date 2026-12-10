/**
 * Setup trusts an observed settings absence only at the settings path it
 * resolves; an absence observed anywhere else never hides existing settings.
 */
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";

import { makeSetupFixture } from "../testing.js";
import { SetupWorkspace, type SetupWorkspaceRequest } from "./setup-workspace.js";
import { setupWorkspaceTestLayer } from "./test-helpers.js";

describe("setup preparation over an observed settings absence", () => {
  it.effect(
    "reuses first-use absence for an unattended refusal and checks a later request anew",
    () => {
      const fixture = makeSetupFixture();
      const settingsPath = path.join(fixture.root, "axm.json");
      const request: SetupWorkspaceRequest = {
        scope: "project",
        projectRoot: decodeAbsolutePathSync(fixture.root),
        nonInteractive: true,
        scopeExplicit: true,
        telemetryEnabled: false,
      };
      return fixture
        .provide(
          Effect.gen(function* () {
            const host = yield* FileSystem.FileSystem;
            let probes = 0;
            const counted = FileSystem.make({
              ...host,
              access: (name, options) =>
                Effect.suspend(() => {
                  if (name === settingsPath) probes++;
                  return host.access(name, options);
                }),
            });
            const original = fixture.snapshot();
            expect(yield* counted.exists(settingsPath)).toBe(false);
            const refused = yield* SetupWorkspace.prepare({
              ...request,
              observedSettings: { settingsPath, exists: false },
            }).pipe(Effect.provideService(FileSystem.FileSystem, counted));
            expect(refused).toMatchObject({
              _tag: "ApprovalRequired",
              outcome: { changed: false },
            });
            expect(probes).toBe(1);
            expect(fixture.snapshot()).toEqual(original);
            fixture.writeFile("axm.json", '{"agents":["codex"]}');
            const next = yield* SetupWorkspace.prepare(request).pipe(
              Effect.provideService(FileSystem.FileSystem, counted),
            );
            expect(next).toMatchObject({
              _tag: "SetupWorkspace",
              settingsExist: true,
              settingsPath,
            });
            expect(probes).toBe(2);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );

  it.effect("finds existing settings when the absence was observed at another path", () => {
    const fixture = makeSetupFixture({
      files: {
        "axm.json": JSON.stringify({
          agents: ["claude-code"],
          skills: {},
          instructionFiles: { fileName: "AGENTS.md" },
        }),
        "axm.lock": "version = 1\n",
        "AGENTS.md": "# Team instructions\n",
      },
    });
    const settingsPath = path.join(fixture.root, "axm.json");
    const setupRequest: SetupWorkspaceRequest = {
      scope: "project",
      agents: ["codex"],
      nonInteractive: false,
      projectRoot: decodeAbsolutePathSync(fixture.root),
      telemetryEnabled: false,
      observedSettings: {
        settingsPath: path.join(fixture.root, "nested", "axm.json"),
        exists: false,
      },
    };
    return fixture
      .provide(
        Effect.gen(function* () {
          const prepared = yield* SetupWorkspace.prepare(setupRequest);
          if (prepared._tag !== "SetupWorkspace") return yield* Effect.die("approval required");
          expect({
            settingsExist: prepared.settingsExist,
            settingsPath: prepared.settingsPath,
          }).toEqual({ settingsExist: true, settingsPath });
        }).pipe(Effect.provide(setupWorkspaceTestLayer(setupRequest))),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
