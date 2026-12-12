import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { applyPlanExecution } from "@agentxm/workspace-kernel/operations";
import { PublishExtensions } from "../index.js";
import {
  makePublishWorld,
  makeRemotePublishWorld,
  remoteRequest,
  runPublish,
  publishDocument,
  publishFailureOf,
  requestFor,
} from "../test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/publish/prepared-distribution-is-revalidated",
  title: "Prepared publication refuses changed bytes or file-selection policy",
  statement:
    "Before the first upload, even within an enclosing observation phase, publish shall rediscover its effective file-selection inputs and rebuild the selected distribution, refuse changed source bytes or policy with no upload, and publish the exact prepared archive when both remain unchanged.",
  class: "functional",
  role: "experience",
  goals: ["trustworthy-distribution"],
  boundary: "platform",
  boundaryRationale:
    "Real filesystem edits distinguish policy rediscovery from rereading only previously observed files.",
  methods: ["decision-table", "example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("prepared distribution freshness", () => {
  for (const change of [
    "bytes",
    "manifest-policy",
    "new-ancestor",
    "edited-ancestor",
    "new-nested",
    "standalone",
    "unchanged",
    "excluded-bytes",
  ] as const) {
    it.effect(change, () =>
      Effect.gen(function* () {
        const world = makePublishWorld({ settings: { skills: { review: "workspace" } } });
        try {
          const packageRoot = world.write("skill", {
            name: "review",
            publishExclude: ["notes.txt", "**/.gitignore"],
          });
          const root = nodePath.dirname(nodePath.dirname(packageRoot));
          if (change !== "standalone") fs.mkdirSync(nodePath.join(root, ".git"));
          const policy = nodePath.join(root, ".gitignore");
          if (change === "edited-ancestor") fs.writeFileSync(policy, "missing-*\n");
          fs.writeFileSync(nodePath.join(packageRoot, "notes.txt"), "before");
          yield* world.provide(
            workspaceQuery(
              Effect.gen(function* () {
                const ready = yield* PublishExtensions.prepare(
                  requestFor(world, { preview: false }),
                );
                expect(ready._tag).toBe("Ready");
                if (ready._tag !== "Ready") throw new Error("Expected a prepared candidate");
                switch (change) {
                  case "manifest-policy": {
                    const file = nodePath.join(packageRoot, "skill.json");
                    fs.writeFileSync(
                      file,
                      fs.readFileSync(file, "utf8").replace("notes.txt", "other.txt"),
                    );
                    break;
                  }
                  case "bytes":
                    fs.appendFileSync(nodePath.join(packageRoot, "src", "SKILL.md"), "\nchanged\n");
                    break;
                  case "new-ancestor":
                    fs.writeFileSync(policy, "missing-*\n");
                    break;
                  case "edited-ancestor":
                    fs.writeFileSync(policy, "other-missing-*\n");
                    break;
                  case "new-nested":
                    fs.writeFileSync(
                      nodePath.join(packageRoot, "src", ".gitignore"),
                      "missing-*\n",
                    );
                    break;
                  case "standalone":
                    fs.writeFileSync(nodePath.join(packageRoot, ".gitignore"), "missing-*\n");
                    break;
                  case "excluded-bytes":
                    fs.writeFileSync(nodePath.join(packageRoot, "notes.txt"), "after");
                    break;
                  case "unchanged":
                    break;
                }
                const outcome = yield* PublishExtensions.previewOrApply(
                  ready.candidate,
                  applyPlanExecution({
                    approval: "preapproved",
                    acceptedPolicies: new Set(),
                    recovery: { command: [], arguments: [] },
                  }),
                );
                const document = publishDocument(outcome);
                if (change === "unchanged" || change === "excluded-bytes") {
                  expect(document.counts.published).toBe(1);
                  expect(new Uint8Array(world.archive("review"))).toEqual(
                    ready.candidate.uploadCandidates[0]?.archive.copyBytes(),
                  );
                } else {
                  expect(document.counts.published).toBe(0);
                  expect(publishFailureOf(outcome).detail).toContain("changed");
                  expect(world.target.storedFiles()).toEqual([]);
                }
              }),
            ),
          );
        } finally {
          world.cleanup();
        }
      }),
    );
  }
});

it.effect(
  "ignore selection and archive assembly share one directory listing and publishing refuses a redirected directory",
  () =>
    Effect.gen(function* () {
      const listed: Array<{ directory: string; names: ReadonlyArray<string> }> = [];
      const bytes: string[] = [];
      const world = makePublishWorld({
        settings: { skills: { review: "workspace" } },
        onDirectoryRead: (directory, names) => listed.push({ directory, names: [...names] }),
        onFileRead: (file) => bytes.push(file),
      });
      try {
        const root = world.write("skill", { name: "review" });
        const selected = nodePath.join(root, "examples");
        fs.mkdirSync(selected);
        fs.writeFileSync(nodePath.join(selected, "local.md"), "local example");
        const outside = nodePath.join(nodePath.dirname(nodePath.dirname(root)), "elsewhere");
        fs.mkdirSync(outside);
        fs.writeFileSync(nodePath.join(outside, "foreign.md"), "private example");
        yield* world.provide(
          workspaceQuery(
            Effect.gen(function* () {
              const ready = yield* PublishExtensions.prepare(requestFor(world, { preview: false }));
              expect(ready._tag).toBe("Ready");
              if (ready._tag !== "Ready") throw new Error("Expected a prepared candidate");
              expect(
                listed.filter((read) => read.directory === selected).map((read) => read.names),
              ).toEqual([["local.md"]]);
              expect(bytes).toContain(nodePath.join(selected, "local.md"));
              fs.renameSync(selected, selected + "-moved");
              fs.symlinkSync(outside, selected, "dir");
              const outcome = yield* PublishExtensions.previewOrApply(
                ready.candidate,
                applyPlanExecution({
                  approval: "preapproved",
                  acceptedPolicies: new Set(),
                  recovery: { command: [], arguments: [] },
                }),
              );
              expect(publishDocument(outcome).counts.published).toBe(0);
              expect(world.target.storedFiles()).toEqual([]);
              expect(fs.realpathSync(selected)).toBe(outside);
              expect(fs.readFileSync(nodePath.join(outside, "foreign.md"), "utf8")).toBe(
                "private example",
              );
            }),
          ),
        );
      } finally {
        world.cleanup();
      }
    }),
);

it.effect("source changed while authoritative preview is pending: true", () =>
  Effect.gen(function* () {
    const entered = yield* Deferred.make<void>();
    const release = yield* Deferred.make<void>();
    const world = makeRemotePublishWorld({
      settings: { skills: { review: "workspace" } },
      beforePreviewResponse: Deferred.succeed(entered, undefined).pipe(
        Effect.andThen(Deferred.await(release)),
      ),
    });
    try {
      const root = world.write("skill", { name: "review" });
      const pending = yield* world.provide(runPublish(remoteRequest())).pipe(Effect.forkScoped);
      yield* Deferred.await(entered);
      expect(world.uploads).toHaveLength(0);
      fs.appendFileSync(
        nodePath.join(root, "src", "SKILL.md"),
        "\nChanged while authorization was pending.\n",
      );
      yield* Deferred.succeed(release, undefined);
      const outcome = yield* Fiber.join(pending);
      const document = publishDocument(outcome);
      expect(world.uploads).toHaveLength(0);
      expect(document.counts.published).toBe(0);
      expect(publishFailureOf(outcome).detail).toContain("changed");
    } finally {
      world.cleanup();
    }
  }).pipe(Effect.scoped),
);
