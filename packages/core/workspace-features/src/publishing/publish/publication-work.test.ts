import * as fs from "node:fs";
import * as nodePath from "node:path";
import { expect, it } from "@effect/vitest";
import { unzipSync } from "fflate";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { applyPlanExecution } from "@agentxm/workspace-kernel/operations";
import { makePublishWorld, requestFor } from "../test-helpers.js";
import { PublishExtensions } from "../index.js";

for (const source of ["declared", "directory"] as const) {
  it.effect(
    `${source} publication shares the selected payload with archive consumers and detects a changed source`,
    () =>
      Effect.gen(function* () {
        const reads: Array<string> = [];
        const manifests: Array<string> = [];
        const world = makePublishWorld({
          settings: { skills: { review: "workspace" } },
          onFileRead: (path, bytes) => {
            if (nodePath.basename(path) === "evidence.txt")
              reads.push(new TextDecoder().decode(bytes));
            if (nodePath.basename(path) === "skill.json")
              manifests.push(new TextDecoder().decode(bytes));
          },
        });
        try {
          const root =
            source === "declared"
              ? world.write("skill", { name: "review" })
              : nodePath.join(world.root, "upstream");
          if (source === "directory") {
            fs.mkdirSync(root);
            fs.writeFileSync(nodePath.join(root, "SKILL.md"), "# Review\n");
          }
          const payload = nodePath.join(root, "evidence.txt");
          const manifestFile = nodePath.join(root, "skill.json");
          const manifest =
            source === "declared" ? fs.readFileSync(manifestFile, "utf8") : undefined;
          fs.writeFileSync(payload, "previous");
          yield* world.provide(
            workspaceQuery(
              Effect.gen(function* () {
                // An embedding caller has already observed the upstream bytes at its source port.
                expect(yield* (yield* FileSystem.FileSystem).readFileString(payload)).toBe(
                  "previous",
                );
                fs.writeFileSync(payload, "prepared");
                const prepared = yield* PublishExtensions.prepare(
                  requestFor(world, {
                    preview: false,
                    selectors: ["@acme/skills/review"],
                    ...(source === "directory" ? { from: root, extensionVersion: "1.0.0" } : {}),
                  }),
                );
                if (prepared._tag !== "Ready")
                  return expect.unreachable("Expected a ready publication");
                const candidate = prepared.candidate.uploadCandidates[0];
                if (candidate === undefined)
                  return expect.unreachable("Expected one upload candidate");
                const name = source === "directory" ? "src/evidence.txt" : "evidence.txt";
                expect(candidate.archivePlan.included.map((entry) => entry.path)).toContain(name);
                for (const archive of [
                  candidate.archive.copyBytes(),
                  candidate.archive.copyBytes(),
                ]) {
                  expect(new TextDecoder().decode(unzipSync(archive)[name])).toBe("prepared");
                }
                expect(reads).toEqual(["previous", "prepared"]);
                expect(manifests).toEqual(manifest === undefined ? [] : [manifest]);
                fs.writeFileSync(payload, "changed");
                const applied = yield* PublishExtensions.previewOrApply(
                  prepared.candidate,
                  applyPlanExecution({
                    approval: "preapproved",
                    acceptedPolicies: new Set(),
                    recovery: { command: ["publish"], arguments: [] },
                  }),
                );
                expect(applied.disposition._tag).toBe("Failed");
                expect(world.target.storedFiles()).toEqual([]);
                // The candidate seal, admission check and distribution rebuild each witness the new source.
                expect(reads).toEqual(["previous", "prepared", "changed", "changed", "changed"]);
              }),
            ),
          );
        } finally {
          world.cleanup();
        }
      }),
  );
}
