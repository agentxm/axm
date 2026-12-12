import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { readSettings } from "./test-helpers.js";
import { applyInstall, installRequest, makeInstallWorld } from "../../testing/install-world.js";

export const specification = defineSpecification({
  requirement: "cli/install/non-installable-sources-do-not-mutate",
  title: "Install rejects a source it cannot install without changing the workspace",
  statement:
    "An install from a bare name, an unknown extension type or a missing or empty local path shall fail without changing the workspace, identify an unmatched local path and give guidance distinguishing absence from a lack of matching extensions.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundaryRationale:
    "Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.",
  boundary: "platform",
  methods: ["property", "example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "Whether an unknown extension type in a registry name fails as usage guidance or as not found is undecided; the scenario accepts either outcome.",
  ],
});

/** Bare names: valid-looking identifiers that are not FQNs or locators. */
const bareName = FastCheck.stringMatching(/^[a-z][a-z0-9-]{0,30}$/);

describe("Non-installable install sources", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  fastCheckIt.prop({ name: bareName }, { numRuns: 25 })(
    "any bare name fails as usage guidance and leaves the workspace untouched",
    ({ name }) => {
      const { workspace, cleanup } = makeInstallWorld();
      cleanups.push(cleanup);
      const settingsBefore = JSON.stringify(readSettings(workspace));
      const lockBefore = workspace.readFile("axm.lock");
      // eslint-disable-next-line no-restricted-syntax -- The fast-check Vitest adapter requires a Promise-returning property callback.
      return Effect.runPromise(
        workspace
          .provide(
            Effect.gen(function* () {
              const failure = yield* applyInstall(
                installRequest({ subject: { kind: "source", source: name } }),
              ).pipe(Effect.flip);

              expect(failure).toBeInstanceOf(OperationRefused);
              if (failure instanceof OperationRefused) {
                expect(failure.category).toBe("usage");
              }
              expect(JSON.stringify(readSettings(workspace))).toBe(settingsBefore);
              expect(workspace.readFile("axm.lock")).toBe(lockBefore);
              expect(workspace.exists("agent_extensions")).toBe(false);
            }),
          )
          .pipe(Effect.provide(NodeServices.layer), Effect.scoped),
      );
    },
  );

  it.effect.each([
    { source: "./missing", detail: "Source path not found" },
    { source: "./empty", detail: "No matching installable extensions" },
  ])("distinguishes the source failure at $source", ({ source, detail }) => {
    const { workspace, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    workspace.writeFile("empty/README.md", "No packages here.");
    const before = workspace.snapshot();
    return workspace
      .provide(
        Effect.gen(function* () {
          const failure = yield* applyInstall(
            installRequest({ subject: { kind: "source", source } }),
          ).pipe(Effect.flip);
          expect(failure).toMatchObject({ category: "not_found" });
          if (failure instanceof OperationRefused) {
            expect(failure.detail).toContain(source);
            expect(failure.detail).toContain(detail);
            expect(failure.recover).toBeTruthy();
          }
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("an unknown plural type in a registry name is rejected without mutation", () => {
    const { workspace, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    const settingsBefore = JSON.stringify(readSettings(workspace));
    return workspace
      .provide(
        Effect.gen(function* () {
          const failure = yield* applyInstall(
            installRequest({ subject: { kind: "source", source: "@acme/widgets/thing" } }),
          ).pipe(Effect.flip);

          expect(failure).toBeInstanceOf(OperationRefused);
          if (failure instanceof OperationRefused) {
            expect(["usage", "not_found"]).toContain(failure.category);
          }
          expect(JSON.stringify(readSettings(workspace))).toBe(settingsBefore);
          expect(workspace.exists("agent_extensions")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
