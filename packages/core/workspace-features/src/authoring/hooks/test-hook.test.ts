import * as nodeFs from "node:fs";
import * as nodePath from "node:path";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import {
  computePackageContentHash,
  workspaceQuery,
  WorkspaceLocation,
  hookReceiptFilename,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  authoringWorkspaceLayer,
  authoringWorkspaceEnvironment,
  makeAuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { TestHook } from "./test-hook.js";

// Real child processes and a real package directory: the receipt's content hash
// is the package's own hash whatever bytes its files hold, and a hook that
// rewrites its own package earns no current-content receipt.
describe("hook fixture execution receipts", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** Echo stdin to stdout, so a passing fixture proves the input it was fed. */
  const ECHO = "process.stdin.pipe(process.stdout);";
  const INPUT = '{"hook_event_name":"PreToolUse"}';

  const manifest = {
    owner: "@acme",
    type: "hook",
    name: "audit",
    version: "1.0.0",
    implementations: [
      {
        id: "claude",
        protocol: "claude-code",
        bindings: [
          {
            id: "audit",
            event: "PreToolUse",
            handler: { type: "command", runtime: "node", entrypoint: "src/hook.cjs" },
          },
        ],
      },
    ],
    fixtures: [
      {
        id: "one",
        implementation: "claude",
        binding: "audit",
        input: "fixtures/input.json",
        expect: { exitCode: 0, stdout: "fixtures/stdout.txt" },
      },
    ],
  };

  /** A workspace holding one Hook package at `hooks/audit` whose manifest bytes are `manifestBytes`. */
  const arrange = (options: { readonly manifestBytes?: Uint8Array; readonly script?: string }) => {
    const workspace = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
    cleanups.push(workspace.cleanup);
    const root = nodePath.join(workspace.root, "hooks/audit");
    workspace.write("hooks/audit/src/hook.cjs", options.script ?? ECHO);
    workspace.write("hooks/audit/fixtures/input.json", INPUT);
    workspace.write("hooks/audit/fixtures/stdout.txt", INPUT);
    nodeFs.writeFileSync(
      nodePath.join(root, "hook.json"),
      options.manifestBytes ?? new TextEncoder().encode(JSON.stringify(manifest)),
    );
    return { workspace, root };
  };

  it.live("records the package's own content hash for a manifest with a byte-order mark", () => {
    const arranged = arrange({
      manifestBytes: new Uint8Array([
        0xef,
        0xbb,
        0xbf,
        ...new TextEncoder().encode(JSON.stringify(manifest)),
      ]),
    });
    return Effect.gen(function* () {
      const receipt = yield* TestHook.run({ directory: "hooks/audit" });
      expect(receipt.passed).toBe(true);
      expect(receipt.contentHash).toBe(yield* computePackageContentHash(arranged.root));
    }).pipe(Effect.provide(authoringWorkspaceLayer(arranged.workspace)));
  });

  it.live("refuses a run whose hook rewrites its manifest", () => {
    const arranged = arrange({
      script:
        'const fs = require("node:fs"); fs.appendFileSync("hook.json", " "); process.stdin.pipe(process.stdout);',
    });
    const manifestPath = nodePath.join(arranged.root, "hook.json");
    let manifestReads = 0;
    const counted = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const platform = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...platform,
          readFile: (file) =>
            Effect.suspend(() => {
              if (file === manifestPath) manifestReads++;
              return platform.readFile(file);
            }),
        });
      }),
    ).pipe(Layer.provideMerge(NativePlatformTest));
    const environment = authoringWorkspaceEnvironment(arranged.workspace, counted);
    return workspaceQuery(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const before = yield* fs.readFileString(manifestPath);
        expect(yield* fs.readFileString(manifestPath)).toBe(before);
        expect(manifestReads).toBe(1);
        const failure = yield* TestHook.run({ directory: "hooks/audit" }).pipe(Effect.flip);
        expect(failure).toMatchObject({
          detail: "Hook execution changed package content; no current-content receipt was written",
        });
        // One manifest for admission, one independent hash after the child process.
        expect(manifestReads).toBe(3);
        expect(yield* fs.readFileString(manifestPath)).toBe(before + " ");
        const location = yield* WorkspaceLocation;
        expect(
          nodeFs.existsSync(
            nodePath.join(location.runtimeDir, "hook-tests", hookReceiptFilename(arranged.root)),
          ),
        ).toBe(false);
      }),
    ).pipe(Effect.provide(environment.layer));
  });
});
