/**
 * How the repository visibility intent reads the authored manifest.
 *
 * The decode of `publish.visibility` stays lenient, so a manifest the strict
 * schema rejects still declares its intent rather than falling back to the
 * workspace default, and a package of another origin still declares none.
 */

import * as fs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { reconcile, status } from "../lifecycle/visibility.js";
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

      yield* world.provide(reconcile({ target }).pipe(Effect.exit));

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

      yield* world.provide(status(registryTarget));

      expect(world.requests).toHaveLength(1);
      expect(Object.fromEntries(world.requests[0]?.url.searchParams ?? [])).toEqual({});
    }),
  );
});
