import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { CreateExtension } from "./create/create-extension.js";
import { authoringTypes } from "./test-support/authoring-packages.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "./test-support/authoring-workspace.js";
import { createRequestFor } from "./test-support/create-requests.js";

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
