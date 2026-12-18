/**
 * Planning a Pack install takes the workspace authority scan's decode of each
 * workspace-authored member instead of reading its manifest again. That
 * handoff ends with planning: applying the install rescans workspace authority
 * under the transition lock, refusing a member whose source changed after the
 * candidate was validated.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import {
  applyPlanExecution,
  deriveOperationOutcome,
  makeOperationLifecycle,
  OperationLifecycle,
  type OperationLifecycleService,
} from "@agentxm/workspace-kernel/operations";

import { installRequest, makeInstallWorld } from "../../../testing/install-world.js";
import { writeMinimalPackage } from "../../../testing/local-packages.js";
import { InstallExtensions } from "../install-extensions.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe("Applying a Pack install reads each workspace-authored member afresh", () => {
  it.effect(
    "refuses the transition when a member's source changes after the candidate was validated",
    () =>
      Effect.gen(function* () {
        const created = makeInstallWorld({
          settings: {
            knowledge: { notes: { source: "workspace" } },
            rules: { style: { source: "workspace" } },
          },
        });
        cleanups.push(created.cleanup);
        const notes = nodePath.join(created.workspace.root, "knowledge", "notes");
        writeMinimalPackage(notes, "knowledge", { name: "notes" });
        writeMinimalPackage(nodePath.join(created.workspace.root, "rules", "style"), "rule", {
          name: "style",
        });
        created.registry.writePack("toolkit", [
          {
            version: "1.0.0",
            dependencies: { "@acme/knowledge/notes": "^1.0.0", "@acme/rules/style": "^1.0.0" },
          },
        ]);
        const operationResult = yield* Effect.gen(function* () {
          const candidate = yield* InstallExtensions.prepare(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/toolkit" },
            }),
          );
          const lifecycle = yield* makeOperationLifecycle({ name: "Install pack", mode: "apply" });
          // A foreign edit lands once the candidate's freshness was validated
          // and the transition begins applying, so only the under-lock rescan
          // of workspace authority can observe it.
          const editingWhenApplyStarts: OperationLifecycleService = {
            ...lifecycle,
            publish: (make) => {
              const event = make(0, 0);
              if (event._tag === "PhaseStarted" && event.phase === "apply") {
                fs.writeFileSync(
                  nodePath.join(notes, "src", "index.md"),
                  "# Notes\n\nEdited before the transition.\n",
                );
              }
              return lifecycle.publish(make);
            },
          };
          const { operationResult } = yield* InstallExtensions.previewOrApply(
            candidate,
            applyPlanExecution({
              approval: "preapproved",
              acceptedPolicies: new Set(["accept-execution-changes"]),
              recovery: { command: ["install"], arguments: [] },
            }),
          ).pipe(Effect.provideService(OperationLifecycle, editingWhenApplyStarts));
          return operationResult;
        }).pipe(created.workspace.provide, Effect.provide(NodeServices.layer));
        expect(deriveOperationOutcome(operationResult)).toBe("failed");
        expect(operationResult.units).toMatchObject([
          {
            id: "@acme/packs/toolkit",
            state: "failed",
            disposition: "restored",
            error: { category: "conflict" },
          },
        ]);
      }),
    { timeout: 60_000 },
  );
});
