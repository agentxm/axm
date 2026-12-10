import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { workspaceQuery, verifyWorkspaceRead } from "@agentxm/workspace-kernel/workspace-state";
import { KnowledgeIndex } from "../knowledge-index.js";

import { captureInstalledKnowledgeCorpus } from "./installed-corpus.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

describe("Installed Knowledge corpus selection", () => {
  it.effect("refuses a named bundle that is not installed", () => {
    const workspace = makeKnowledgeFixtureWorkspace({
      bundles: [{ name: "platform", documents: {} }],
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const failure = yield* captureInstalledKnowledgeCorpus({ bundle: "absent" }).pipe(
            Effect.flip,
          );
          expect(failure).toMatchObject({
            _tag: "KnowledgeCorpusUnavailable",
            reason: "bundle-not-installed",
            bundle: "absent",
          });
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
  it.effect(
    "two callers share a confirmed corpus and index while a fresh gate sees changed bytes",
    () => {
      const workspace = makeKnowledgeFixtureWorkspace({
        bundles: [
          { name: "platform", documents: { "session.md": knowledgeDocument("# Session\n") } },
        ],
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            const source = workspace.sourcePath("platform", "session.md");
            const fs = yield* FileSystem.FileSystem;
            const index = yield* KnowledgeIndex;
            let reads = 0;
            let builds = 0;
            const counted = FileSystem.make({
              ...fs,
              readFile: (file) =>
                Effect.suspend(() => {
                  if (file === source) reads++;
                  return fs.readFile(file);
                }),
            });
            yield* workspaceQuery(
              Effect.gen(function* () {
                const [one, two] = yield* Effect.all(
                  [captureInstalledKnowledgeCorpus(), captureInstalledKnowledgeCorpus()],
                  { concurrency: 2 },
                );
                expect(one).toEqual(two);
                expect(reads).toBe(2);
                expect(builds).toBe(1);
                if (one.outcome !== "ready" || two.outcome !== "ready")
                  return yield* Effect.die("stable corpus was rejected");
                const first = one.snapshot.concepts.find(
                  (item) => item.ref.conceptId === "session",
                );
                const second = two.snapshot.concepts.find(
                  (item) => item.ref.conceptId === "session",
                );
                expect(first?.sourceBytes.length).toBeGreaterThan(0);
                first?.sourceBytes.fill(0);
                expect(second?.sourceBytes.some((byte) => byte !== 0)).toBe(true);
                workspace.writeDocument(
                  "session.md",
                  knowledgeDocument("# Changed session\n"),
                  "platform",
                );
                const fresh = yield* verifyWorkspaceRead(captureInstalledKnowledgeCorpus());
                expect(
                  fresh.outcome === "ready" &&
                    fresh.snapshot.fingerprint !== one.snapshot.fingerprint,
                ).toBe(true);
                expect(reads).toBe(4);
                expect(builds).toBe(2);
              }),
            ).pipe(
              Effect.provideService(FileSystem.FileSystem, counted),
              Effect.provideService(KnowledgeIndex, {
                ...index,
                makeSnapshot: (inputs) =>
                  Effect.suspend(() => {
                    builds++;
                    return index.makeSnapshot(inputs);
                  }),
              }),
            );
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
    },
  );
});
