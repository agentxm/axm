/**
 * MCP sync and removal under observed-state changes: the locked writer renders
 * a changed preimage again, and route retargets, escapes, hard links and
 * unrepresentable renders are refused before any native write.
 */
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Result from "effect/Result";
import { makeRecordingNativeWriteAuthority } from "../testing.js";
import { NativeWriteAuthority } from "../native-write-authority.js";
import type { McpServerDeclaration } from "./expected-entry.js";
import {
  prepareMcpServerRemovals,
  removeMcpServerFromAgents,
  syncInlineMcpServerToAgents,
} from "./sync.js";

const nativeDirectoryInputs = { skillsDirectoryOverrides: {} };

const foreign = { command: "foreign-server" };
const managed = {
  command: "node",
  "x-axm": { v: 1, managed: true, ext: "@workspace/mcps/review", source: "inline" },
};

const inlineEntry: McpServerDeclaration = {
  kind: "inline",
  connection: { transport: "stdio", command: "node", env: {} },
  enabled: true,
};

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** A real workspace directory removed when the case ends. */
const withWorkspace = <A, E, R>(use: (root: string) => Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-prepared-"))),
    use,
    (root) => Effect.sync(() => rmSync(root, { recursive: true, force: true })),
  );

/**
 * Run over the Node platform with a recording native write authority, calling
 * `beforeRead` before each string read with that path's one-based read ordinal.
 */
const observe = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    FileSystem.FileSystem | NativeWriteAuthority | NodeServices.NodeServices
  >,
  beforeRead?: (path: string, ordinal: number) => void,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const authority = yield* makeRecordingNativeWriteAuthority;
    const ordinals = new Map<string, number>();
    const hooked: FileSystem.FileSystem = {
      ...fs,
      readFileString: (path, encoding) =>
        Effect.suspend(() => {
          const ordinal = (ordinals.get(path) ?? 0) + 1;
          ordinals.set(path, ordinal);
          beforeRead?.(path, ordinal);
          return fs.readFileString(path, encoding);
        }),
    };
    const result = yield* effect.pipe(
      Effect.provideService(FileSystem.FileSystem, hooked),
      Effect.provide(authority.layer),
      Effect.result,
    );
    return { result, authority: yield* authority.observed };
  }).pipe(Effect.provide(NodeServices.layer));

const failureOf = <A, E>(result: Result.Result<A, E>) =>
  Result.isFailure(result) ? result.failure : undefined;

const addReview = (root: string, agentIds: ReadonlyArray<string> = ["claude-code"]) =>
  syncInlineMcpServerToAgents(agentIds, {
    nativeDirectoryInputs,
    workspaceRoot: root,
    serverName: "review",
    entry: inlineEntry,
  });

const removeReview = (
  root: string,
  agentIds: ReadonlyArray<string> = ["claude-code"],
  options: { readonly dryRun?: boolean; readonly scope?: "project" | "user" } = {},
) =>
  removeMcpServerFromAgents(agentIds, {
    nativeDirectoryInputs,
    workspaceRoot: root,
    serverName: "review",
    ...options,
  });

describe("MCP sync writes from a validated proposal", () => {
  it.effect(
    "post-write consumer reporting includes only admitted current aliases of the written config",
    () =>
      withWorkspace((root) =>
        Effect.gen(function* () {
          const path = nodePath.join(root, ".mcp.json");
          const alias = nodePath.join(root, ".cursor/mcp.json");
          const other = nodePath.join(root, "other.json");
          mkdirSync(nodePath.dirname(alias));
          writeFileSync(path, json({ mcpServers: {} }));
          writeFileSync(other, json({ mcpServers: {} }));
          symlinkSync("../.mcp.json", alias);
          const consumers = Effect.gen(function* () {
            const { result } = yield* observe(addReview(root));
            expect(result._tag).toBe("Success");
            if (Result.isFailure(result)) return [];
            return result.success.flatMap(
              (outcome) =>
                outcome.targets?.flatMap(
                  (target) => target.nativeLocation?.potentialReaders ?? [],
                ) ?? [],
            );
          });
          expect(yield* consumers).toContain("cursor");
          unlinkSync(alias);
          symlinkSync("../other.json", alias);
          expect(yield* consumers).not.toContain("cursor");
          expect(readFileSync(other, "utf8")).toBe(json({ mcpServers: {} }));
        }),
      ),
  );
  it.effect("a foreign edit before the locked read is rendered again and preserved", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const file = nodePath.join(root, ".mcp.json");
        writeFileSync(file, json({ mcpServers: { foreign } }));
        let underLock = false;
        let prepareReads = 0;
        let lockedReads = 0;
        let entered = false;
        const write = addReview(root).pipe(
          Effect.updateService(NativeWriteAuthority, (writer) => ({
            ...writer,
            withExclusiveWrite: (path, operation) =>
              writer.withExclusiveWrite(
                path,
                Effect.gen(function* () {
                  if (path === file) {
                    entered = true;
                    underLock = true;
                    writeFileSync(file, json({ mcpServers: { foreign }, extra: true }));
                  }
                  return yield* typeof operation === "function" ? operation(undefined) : operation;
                }).pipe(
                  Effect.ensuring(
                    Effect.sync(() => {
                      underLock = false;
                    }),
                  ),
                ),
              ),
          })),
        );
        const observed = yield* observe(write, (path) => {
          if (path !== file) return;
          if (underLock) lockedReads++;
          else if (!entered) prepareReads++;
        });
        expect(prepareReads).toBe(1);
        expect(lockedReads).toBe(1);
        expect(observed.result._tag).toBe("Success");
        expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({
          mcpServers: { foreign, review: { command: "node" } },
          extra: true,
        });
      }),
    ),
  );

  it.effect(
    "consumer readback refuses a config changed after its native writer releases the lock",
    () =>
      withWorkspace((root) =>
        Effect.gen(function* () {
          const target = nodePath.join(root, ".mcp.json");
          const foreign = "{unparseable after publication";
          writeFileSync(target, json({ mcpServers: {} }));
          const readsAfterRelease: string[] = [];
          let released = false;
          let published: unknown;
          const write = addReview(root).pipe(
            Effect.updateService(NativeWriteAuthority, (writer) => ({
              ...writer,
              withExclusiveWrite: (path, operation) =>
                writer.withExclusiveWrite(path, operation).pipe(
                  Effect.tap(() =>
                    Effect.sync(() => {
                      if (path !== target) return;
                      published = JSON.parse(readFileSync(target, "utf8"));
                      writeFileSync(target, foreign);
                      released = true;
                    }),
                  ),
                ),
            })),
          );
          const observed = yield* observe(write, (path) => {
            if (released && target === path) readsAfterRelease.push(readFileSync(target, "utf8"));
          });
          expect(published).toMatchObject({ mcpServers: { review: { command: "node" } } });
          expect(readsAfterRelease).toEqual([foreign]);
          expect(failureOf(observed.result)).toMatchObject({ _tag: "McpConfigInvalid" });
          expect(readFileSync(target, "utf8")).toBe(foreign);
        }),
      ),
  );

  it.effect("a declared route retargeted before validation is refused before any write", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const file = nodePath.join(root, ".mcp.json");
        const first = nodePath.join(root, "first.json");
        const second = nodePath.join(root, "second.json");
        const preimage = json({ mcpServers: { foreign } });
        writeFileSync(first, preimage);
        writeFileSync(second, preimage);
        symlinkSync("first.json", file);
        const observed = yield* observe(addReview(root), (path, ordinal) => {
          // Discovery reads through the route; validation then rechecks it.
          if (path === file && ordinal === 1) {
            unlinkSync(file);
            symlinkSync("second.json", file);
          }
        });
        expect(failureOf(observed.result)).toMatchObject({ _tag: "McpConfigInvalid" });
        expect(readFileSync(first, "utf8")).toBe(preimage);
        expect(readFileSync(second, "utf8")).toBe(preimage);
        expect(observed.authority.records).toEqual([]);
      }),
    ),
  );

  it.effect("hard-linked containers are refused before any write", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const claude = nodePath.join(root, ".mcp.json");
        const cursor = nodePath.join(root, ".cursor/mcp.json");
        mkdirSync(nodePath.dirname(cursor));
        const preimage = json({ mcpServers: { foreign } });
        writeFileSync(claude, preimage);
        linkSync(claude, cursor);
        const observed = yield* observe(addReview(root, ["claude-code", "cursor"]));
        expect(failureOf(observed.result)).toMatchObject({
          _tag: "McpConfigInvalid",
          detail: expect.stringContaining("hardlink"),
        });
        expect(readFileSync(claude, "utf8")).toBe(preimage);
        expect(observed.authority.records).toEqual([]);
      }),
    ),
  );
});

describe("MCP removal under observed-state changes", () => {
  it.effect("a container route escaping the workspace is refused before writing", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const outside = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-outside-"));
        try {
          const file = nodePath.join(root, ".mcp.json");
          const inside = nodePath.join(root, "inside.json");
          const escaped = nodePath.join(outside, "mcp.json");
          const before = json({ mcpServers: { foreign, review: managed } });
          writeFileSync(inside, before);
          writeFileSync(escaped, before);
          symlinkSync("inside.json", file);
          const observed = yield* observe(removeReview(root), (path, ordinal) => {
            // The first preflight has read the referent.
            if (path === inside && ordinal === 2) {
              unlinkSync(file);
              symlinkSync(escaped, file);
            }
          });
          expect(failureOf(observed.result)).toMatchObject({ _tag: "McpConfigInvalid" });
          expect(readFileSync(inside, "utf8")).toBe(before);
          expect(readFileSync(escaped, "utf8")).toBe(before);
          expect(observed.authority.records).toEqual([]);
        } finally {
          rmSync(outside, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect("a container with __proto__ members is withdrawn as before", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const file = nodePath.join(root, ".mcp.json");
        const before =
          '{\n  "__proto__": { "polluted": true },\n  "mcpServers": {\n    "__proto__": { "command": "proto" },\n    "review": ' +
          JSON.stringify(managed) +
          ',\n    "foreign": { "command": "foreign-server" }\n  }\n}\n';
        writeFileSync(file, before);
        const observed = yield* observe(removeReview(root));
        expect(observed.result._tag).toBe("Success");
        expect(readFileSync(file, "utf8")).toBe(
          '{\n  "__proto__": { "polluted": true },\n  "mcpServers": {\n    "__proto__": {\n      "command": "proto"\n    },\n    "foreign": { "command": "foreign-server" }\n  }\n}\n',
        );
      }),
    ),
  );

  it.effect("a YAML render that would orphan an alias is refused before writing", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const file = nodePath.join(root, ".hermes/config.yaml");
        mkdirSync(nodePath.dirname(file));
        const before = [
          "mcp_servers:",
          "  review: &shared",
          "    command: node",
          "    enabled: true",
          "  foreign:",
          "    command: foreign-server",
          "copy: *shared",
          "",
        ].join("\n");
        writeFileSync(file, before);
        const observed = yield* observe(removeReview(root, ["hermes"], { scope: "user" }));
        expect(failureOf(observed.result)).toMatchObject({ _tag: "McpConfigInvalid" });
        expect(readFileSync(file, "utf8")).toBe(before);
        expect(observed.authority.records).toEqual([]);
      }),
    ),
  );
});

describe("MCP withdrawals of several entries from one preparation", () => {
  const managedAs = (name: string) => ({
    ...managed,
    "x-axm": { ...managed["x-axm"], ext: `@workspace/mcps/${name}` },
  });
  const both = json({ mcpServers: { foreign, review: managed, lint: managedAs("lint") } });
  const removalArgs = (root: string) => ({
    nativeDirectoryInputs,
    workspaceRoot: root,
    disableOnly: true,
  });

  /** Withdraw both entries from one preparation, running `between` after the first. */
  const together = (
    root: string,
    agentIds: ReadonlyArray<string>,
    between: () => void = () => undefined,
  ) =>
    Effect.gen(function* () {
      const removals = yield* prepareMcpServerRemovals(agentIds, removalArgs(root));
      const first = yield* removals.remove("review", { dryRun: true });
      between();
      const second = yield* removals.remove("lint", { dryRun: true });
      return [first, second];
    });

  it.effect("a prepared withdrawal admits its primary declaration once before reading it", () =>
    withWorkspace((temporary) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = yield* fs.realPath(temporary);
        const file = nodePath.join(root, ".mcp.json");
        yield* fs.writeFileString(file, both);
        const observed = yield* observe(
          Effect.gen(function* () {
            const removals = yield* prepareMcpServerRemovals(["claude-code"], removalArgs(root));
            let statuses = 0;
            const beforeRead: number[] = [];
            const port: FileSystem.FileSystem = {
              ...fs,
              lstat: (target) =>
                Effect.suspend(() => {
                  if (target === file) statuses++;
                  return fs.lstat(target);
                }),
              readFileString: (target, encoding) =>
                Effect.suspend(() => {
                  if (target === file) beforeRead.push(statuses);
                  return fs.readFileString(target, encoding);
                }),
            };
            yield* removals
              .remove("review", { dryRun: true })
              .pipe(Effect.provideService(FileSystem.FileSystem, port));
            expect(beforeRead[0]).toBe(1);
          }),
        );
        expect(observed.result._tag).toBe("Success");
        expect(observed.authority.records).toEqual([]);
        expect(yield* fs.readFileString(file)).toBe(both);
      }).pipe(Effect.provide(NodeServices.layer)),
    ),
  );

  it.effect("a route retargeted after the first dry run is refused for the second", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        const file = nodePath.join(root, ".mcp.json");
        const other = nodePath.join(root, "other.json");
        writeFileSync(file, both);
        writeFileSync(other, both);
        const observed = yield* observe(
          together(root, ["claude-code"], () => {
            unlinkSync(file);
            symlinkSync("other.json", file);
          }),
        );
        expect(failureOf(observed.result)).toMatchObject({ _tag: "McpConfigInvalid" });
        expect(readFileSync(other, "utf8")).toBe(both);
        expect(observed.authority.records).toEqual([]);
      }),
    ),
  );
});
