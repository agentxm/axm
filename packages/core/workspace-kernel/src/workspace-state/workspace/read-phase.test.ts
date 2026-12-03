import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { expect, layer } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import { inspectKnowledgePackage } from "@agentxm/extension-content/knowledge";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceStateTest } from "../testing.js";
import { inspectKnowledgePackageInPhase } from "./read-phase.js";
import { withWorkspaceObservationReadView } from "./read-view.js";

/** A workspace with one complete Knowledge package. */
const makeWorkspace = Effect.gen(function* () {
  const root = nodeFs.realpathSync(
    nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-knowledge-phase-")),
  );
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => nodeFs.rmSync(root, { recursive: true, force: true })),
  );
  const bundle = nodePath.join(root, "knowledge", "platform");
  nodeFs.mkdirSync(nodePath.join(bundle, "src"), { recursive: true });
  nodeFs.writeFileSync(
    nodePath.join(bundle, "knowledge.json"),
    JSON.stringify({
      owner: "@acme",
      type: "knowledge",
      name: "platform",
      version: "1.0.0",
      description: "Platform guidance",
      format: { name: "okf", version: "0.2" },
      bundleRoot: "src",
    }),
  );
  nodeFs.writeFileSync(
    nodePath.join(bundle, "src", "index.md"),
    '---\nokf_version: "0.2"\n---\n# Platform\n',
  );
  const state = WorkspaceStateTest({
    projectRoot: decodeAbsolutePathSync(root),
    scope: "project",
    allowUninitialized: true,
  }).pipe(
    Layer.provide(WorkspaceFileWriteLocksLive),
    Layer.provide(
      ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${root}/home` } })),
    ),
  );
  return { bundle, state };
});

/** An inspection of `packageRoot` that counts its executions. */
const countedInspection = (packageRoot: string) => {
  const runs = { count: 0 };
  const inspect = Effect.sync(() => {
    runs.count += 1;
  }).pipe(Effect.andThen(inspectKnowledgePackage(packageRoot)));
  return { runs, inspect };
};

layer(NativePlatformTest, { excludeTestServices: true })(
  "Knowledge package inspections in a read phase",
  (it) => {
    it.effect("inspect live content for a consumer retained past its phase", () =>
      Effect.gen(function* () {
        const { bundle, state } = yield* makeWorkspace;
        const { runs, inspect } = countedInspection(bundle);
        const retained = yield* withWorkspaceObservationReadView(
          inspectKnowledgePackageInPhase(bundle, inspect).pipe(
            Effect.as(inspectKnowledgePackageInPhase(bundle, inspect)),
          ),
        ).pipe(Effect.provide(state));
        expect(runs.count).toBe(1);
        yield* retained.pipe(Effect.provide(state));
        expect(runs.count).toBe(2);
      }).pipe(Effect.scoped),
    );

    it.effect("rerun an inspection whose first consumer was interrupted", () =>
      Effect.gen(function* () {
        const { bundle, state } = yield* makeWorkspace;
        const started = yield* Deferred.make<void>();
        const runs = { count: 0 };
        const inspect = Effect.gen(function* () {
          runs.count += 1;
          if (runs.count === 1) {
            yield* Deferred.succeed(started, undefined);
            return yield* Effect.never;
          }
          return yield* inspectKnowledgePackage(bundle);
        });
        const second = yield* withWorkspaceObservationReadView(
          Effect.gen(function* () {
            const first = yield* Effect.forkChild(inspectKnowledgePackageInPhase(bundle, inspect));
            yield* Deferred.await(started);
            const interrupted = yield* Fiber.interrupt(first).pipe(
              Effect.andThen(Fiber.await(first)),
            );
            expect(Exit.hasInterrupts(interrupted)).toBe(true);
            return yield* inspectKnowledgePackageInPhase(bundle, inspect);
          }),
        ).pipe(Effect.provide(state));
        expect(runs.count).toBe(2);
        expect(second.name).toBe("platform");
      }).pipe(Effect.scoped),
    );
  },
);
