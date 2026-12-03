import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { readContainerReceipts } from "../locations/index.js";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { ProjectionDigestSchema, ProjectionUnitPathSchema } from "../workspace-state/index.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import { reconcileNativeManagedRegion, type NativeManagedRegionArgs } from "./index.js";
import { NativeWriteAuthorityLive } from "./live.js";

const regionArgs = (
  root: string,
  region: "rules" | "knowledge",
  body: string,
): NativeManagedRegionArgs => {
  const owner = {
    name: "guide",
    ref: `@acme/${region}/guide`,
    root: `agent_extensions/registry.agentxm.ai/@acme/${region}/guide`,
    scope: "project" as const,
  };
  return {
    workspaceRoot: root,
    ownerRoot: root,
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    scope: "project",
    targetPath: `${root}/AGENTS.md`,
    displayPath: ProjectionUnitPathSchema.make("AGENTS.md"),
    region,
    body,
    gen: ProjectionDigestSchema.make(`sha256:${"a".repeat(64)}`),
    recorded: Option.none(),
    contributors: body.length === 0 ? [] : [owner],
    ownership: [owner],
    configuredAgentIds: ["codex"],
    eligible: body.length > 0,
  };
};

/** The receipt unit a region's insertion is recorded under. */
const regionUnit = (root: string, region: string) => JSON.stringify([region, "project", root]);

describe("native region withdrawal receipts", () => {
  it.effect("keeps another region's receipts when one region withdraws", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "AGENTS.md");
      yield* fs.writeFileString(file, "# Foreign instructions\r\n\r\n");
      const authority = NativeWriteAuthorityLive.pipe(
        Layer.provide(
          Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
        ),
      );
      for (const region of ["rules", "knowledge"] as const)
        yield* reconcileNativeManagedRegion(regionArgs(root, region, `${region} body`)).pipe(
          Effect.provide(authority),
        );
      const units = Effect.map(readContainerReceipts(path.join(root, ".axm")), ({ entries }) =>
        entries.map(({ unit }) => unit).sort(),
      );
      expect(yield* units).toEqual(
        [regionUnit(root, "knowledge"), regionUnit(root, "rules")].sort(),
      );

      yield* reconcileNativeManagedRegion(regionArgs(root, "knowledge", "")).pipe(
        Effect.provide(authority),
      );
      expect(yield* fs.readFileString(file)).not.toContain("axm:knowledge");
      expect(yield* units).toEqual([regionUnit(root, "rules")]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
