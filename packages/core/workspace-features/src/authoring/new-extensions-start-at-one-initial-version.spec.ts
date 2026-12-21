import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { CreateExtension } from "./create/create-extension.js";
import { authoringTypes } from "./test-support/authoring-packages.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "./test-support/authoring-workspace.js";
import { createRequestFor } from "./test-support/create-requests.js";

export const specification = defineSpecification({
  requirement: "cli/new-extensions-start-at-one-initial-version",
  title: "New extensions start at one initial version",
  statement:
    "When a person creates, forks, or imports an extension, AXM shall give the new workspace extension version 0.1.0 regardless of its extension type.",
  class: "functional",
  role: "experience",
  goals: ["authoring-and-creation"],
  methods: ["example", "decision-table"],
  boundary: "platform",
  boundaryRationale:
    "The initial version is the value the authoring feature writes into the new package's manifest, so a real project directory shows it for every extension type a person can create.",
  derivedFrom: [
    "packages/core/workspace-features/src/authoring/initial-version.ts",
    "apps/cli/help/topics/authoring.md",
  ],
  supersedes: ["cli/new-packages-start-at-one-initial-version"],
  assumptions: [
    "The fork and native-import examples of their own specifications observe the same version for forked and imported extensions.",
  ],
  openQuestions: [],
});

describe("Initial extension version", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  for (const row of authoringTypes)
    it.effect(`creates a ${row.type} at version 0.1.0`, () =>
      Effect.gen(function* () {
        const created = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
        cleanups.push(created.cleanup);

        yield* Effect.gen(function* () {
          const candidate = yield* CreateExtension.prepare(createRequestFor(row.type, "review"));
          return yield* CreateExtension.previewOrApply(candidate, applyExecution);
        }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

        expect(
          JSON.parse(created.read(`${row.plural}/review/${row.manifest}`) ?? "null"),
        ).toMatchObject({ type: row.type, version: "0.1.0" });
      }),
    );
});
