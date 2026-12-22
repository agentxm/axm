/**
 * How the repository visibility intent reads the authored manifest.
 *
 * The decode of `publish.visibility` stays lenient, so a manifest the strict
 * schema rejects still declares its intent rather than falling back to the
 * workspace default, and an extension of another origin still declares none.
 */

import * as fs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { afterEach, vi } from "vitest";

import { ManagePublishedVisibility } from "../index.js";
import { jsonRegistryResponse, observedRevision, registryTarget } from "../test-helpers.js";
import { writeAuthoredExtension } from "../testing.js";
import { makeVisibilityWorld, visibilityEvaluation, visibilityIntent } from "./test-helpers.js";

describe("Repository visibility intent", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("a manifest the strict schema rejects still declares its intent", () =>
    Effect.gen(function* () {
      const target = "@acme/hooks/guard";
      const world = makeVisibilityWorld(
        (request) =>
          request.method === "GET"
            ? jsonRegistryResponse({
                ...visibilityEvaluation(visibilityIntent("manifest", "private")),
                target,
              })
            : jsonRegistryResponse({
                target,
                before: "public",
                after: "private",
                authority: { kind: "repository", source: "manifest", fingerprint: "unused" },
                result: "changed",
                revision: "opaque-new-revision",
              }),
        { workspace: "public" },
      );
      cleanups.push(world.cleanup);
      fs.writeFileSync(
        nodePath.join(world.root, "axm.json"),
        JSON.stringify({
          owner: "@acme",
          agents: [],
          skills: { review: "workspace" },
          hooks: { guard: "workspace" },
          publish: { defaultVisibility: "public" },
        }),
      );
      const hookRoot = writeAuthoredExtension(world.root, "hook", { name: "guard" });
      // No implementations: the hook manifest schema rejects it.
      fs.writeFileSync(
        nodePath.join(hookRoot, "hook.json"),
        JSON.stringify({
          owner: "@acme",
          type: "hook",
          name: "guard",
          version: "1.0.0",
          publish: { visibility: "private" },
        }),
      );

      yield* world.provide(ManagePublishedVisibility.reconcile({ target }).pipe(Effect.exit));

      // The manifest's private intent, not the workspace's public default.
      expect(world.requests[1]).toMatchObject({
        ifMatch: observedRevision,
        body: {
          visibility: "private",
          authority: { kind: "repository", source: "manifest" },
        },
      });
    }),
  );

  it.effect(
    "status and a second manifest reader share bytes, then a later evaluation observes changed intent",
    () =>
      Effect.gen(function* () {
        const world = makeVisibilityWorld(() => jsonRegistryResponse(visibilityEvaluation(null)), {
          manifest: "private",
        });
        cleanups.push(world.cleanup);
        const manifest = nodePath.join(world.root, "skills", "review", "skill.json");
        const reads: Array<string> = [];
        const parse = vi.spyOn(JSON, "parse");
        cleanups.push(() => parse.mockRestore());
        const parses = (text: string) =>
          parse.mock.calls.filter(([input]) => input === text).length;
        yield* world.provide(
          Effect.gen(function* () {
            const host = yield* FileSystem.FileSystem;
            const counted = FileSystem.make({
              ...host,
              readFile: (file) =>
                host.readFile(file).pipe(
                  Effect.tap((bytes) =>
                    Effect.sync(() => {
                      if (file === manifest) reads.push(new TextDecoder().decode(bytes));
                    }),
                  ),
                ),
            });
            const read = workspaceQuery(
              Effect.gen(function* () {
                yield* ManagePublishedVisibility.status(registryTarget);
                return yield* (yield* FileSystem.FileSystem).readFileString(manifest);
              }),
            ).pipe(Effect.provideService(FileSystem.FileSystem, counted));
            const first = yield* read;
            expect(reads).toEqual([first]);
            expect(parses(first)).toBe(1);
            expect(world.requests[0]?.url.searchParams.get("intentVisibility")).toBe("private");
            const changed = first.replace('"private"', '"public"');
            yield* host.writeFileString(manifest, changed);
            expect(yield* read).toBe(changed);
            expect(reads).toEqual([first, changed]);
            expect(parses(changed)).toBe(1);
            expect(world.requests[1]?.url.searchParams.get("intentVisibility")).toBe("public");
          }),
        );
      }),
  );

  it.effect("a manifest of another origin declares no intent", () =>
    Effect.gen(function* () {
      const world = makeVisibilityWorld(() => jsonRegistryResponse(visibilityEvaluation(null)));
      cleanups.push(world.cleanup);
      fs.writeFileSync(
        nodePath.join(world.root, "skills", "review", "skill.json"),
        JSON.stringify({
          owner: "@other",
          type: "skill",
          name: "review",
          version: "1.0.0",
          publish: { visibility: "private" },
        }),
      );

      yield* world.provide(ManagePublishedVisibility.status(registryTarget));

      expect(world.requests).toHaveLength(1);
      expect(Object.fromEntries(world.requests[0]?.url.searchParams ?? [])).toEqual({});
    }),
  );
});
