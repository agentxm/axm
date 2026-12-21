import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { CreateExtension } from "./create/create-extension.js";
import { authoringTypes } from "./test-support/authoring-packages.js";
import {
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "./test-support/authoring-workspace.js";
import { createRequestFor } from "./test-support/create-requests.js";

describe("Create-only authoring", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  for (const row of authoringTypes)
    for (const fault of ["configured", "occupied"] as const)
      it.effect(`refuses ${fault} ${row.type} creation`, () =>
        Effect.gen(function* () {
          const created = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
          cleanups.push(created.cleanup);
          if (fault === "configured") {
            created.writeSettings({
              owner: "@acme",
              agents: [],
              [row.settingsKey]: { review: { source: "workspace" } },
            });
          } else {
            created.write(`${row.plural}/review/notes.txt`, "Unfinished authored content\n");
          }
          const before = created.snapshot();

          const failure = yield* CreateExtension.prepare(createRequestFor(row.type, "review")).pipe(
            Effect.provide(authoringWorkspaceLayer(created)),
            Effect.flip,
          );

          expect(failure).toMatchObject({
            _tag: fault === "configured" ? "CreateNameConfigured" : "CreateDestinationExists",
          });
          expect(created.snapshot()).toEqual(before);
        }),
      );
});
