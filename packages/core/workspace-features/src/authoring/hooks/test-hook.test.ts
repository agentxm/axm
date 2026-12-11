import { createHash, Hash } from "node:crypto";
import { vi } from "vitest";
import { hookReceiptFilename, observeHookConfigurationHash } from "@agentxm/extension-kinds/hooks";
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
  verifyWorkspaceRead,
  withLiveWorkspaceObservations,
  WorkspaceLocation,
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

  it.effect(
    "equivalent Hook configuration hashes one byte stream and an edited value hashes a new stream",
    () =>
      Effect.gen(function* () {
        const state = authoringWorkspaceLayer(arrange({}).workspace);
        const original = { mode: "check", target: "src" };
        const other = { target: "src", mode: "check" };
        const expected = createHash("sha256")
          .update('[["mode","check"],["target","src"]]')
          .digest("hex");
        const source = (values: typeof original) =>
          JSON.stringify(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)));
        const spy = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (p) => Effect.sync(() => p.mockRestore()),
        );
        const framed = (values: typeof original) =>
          spy.mock.calls.filter(([bytes]) => bytes === source(values)).length;
        yield* workspaceQuery(
          Effect.gen(function* () {
            expect(
              yield* Effect.all(
                [observeHookConfigurationHash(original), observeHookConfigurationHash(other)],
                { concurrency: 2 },
              ),
            ).toEqual([expected, expected]);
            expect(framed(original)).toBe(1);
            other.mode = "apply";
            expect(yield* observeHookConfigurationHash(other)).not.toBe(expected);
            expect(framed(other)).toBe(1);
          }),
        ).pipe(Effect.provide(state));
      }).pipe(Effect.scoped),
  );

  it.effect(
    "Hook review keeps the current and proposed values for each package until its input changes",
    () =>
      Effect.gen(function* () {
        const { workspace, root: bundle } = arrange({});
        const state = authoringWorkspaceLayer(workspace);
        const stored = { message: "stored hook" };
        const proposed = { message: "proposed hook" };
        const spy = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (s) => Effect.sync(() => s.mockRestore()),
        );
        const count = (s: string) =>
          spy.mock.calls.filter(([part]) => part === JSON.stringify([["message", s]])).length;
        yield* Effect.gen(function* () {
          const read = () => observeHookConfigurationHash(proposed, bundle, "proposed");
          const first = yield* workspaceQuery(read());
          // A proposal persisted unchanged has the same digest. Each independently
          // selected value continues to belong to its proposed or configured reader.
          expect(yield* verifyWorkspaceRead(observeHookConfigurationHash(proposed, bundle))).toBe(
            first,
          );
          expect(count(proposed.message)).toBe(1);
          const actual = yield* verifyWorkspaceRead(observeHookConfigurationHash(stored, bundle));
          expect(actual).not.toBe(first);
          expect(yield* withLiveWorkspaceObservations(read())).toBe(first);
          expect(count(proposed.message)).toBe(1);
          expect(count(stored.message)).toBe(1);
          proposed.message = "updated proposal";
          expect(yield* verifyWorkspaceRead(read())).not.toBe(first);
          expect(count(proposed.message)).toBe(1);
          // Neither reader selects the original proposal now. A fresh phase
          // that selects it again must calculate it again.
          proposed.message = "proposed hook";
          expect(yield* verifyWorkspaceRead(read())).toBe(first);
          expect(count(proposed.message)).toBe(2);
        }).pipe(Effect.provide(state));
      }).pipe(Effect.scoped),
  );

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
