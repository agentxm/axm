import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import {
  WorkspaceRecords,
  resolveProjectWorkspaceLayout,
  type ConfiguredRecordRow,
} from "../workspace-state/index.js";
import { WorkspaceReadTest, configuredRow, handle } from "../workspace-state/testing.js";
import { listMaterializableFromDisk } from "./manager-kit.js";

describe("materializable refs from disk", () => {
  const writeJson = (filePath: string, value: unknown) => {
    nodeFs.mkdirSync(nodePath.dirname(filePath), { recursive: true });
    nodeFs.writeFileSync(filePath, JSON.stringify(value, null, 2));
  };

  const writeAuthoredSkill = (baseDir: string) => {
    writeJson(nodePath.join(baseDir, "skills/review/skill.json"), {
      owner: "@acme",
      type: "skill",
      name: "review",
      version: "1.0.0",
    });
    nodeFs.mkdirSync(nodePath.join(baseDir, "skills/review/src"), { recursive: true });
    nodeFs.writeFileSync(nodePath.join(baseDir, "skills/review/src/SKILL.md"), "# Review\n");
  };

  /** List `type` refs from `configured` in a fresh project workspace prepared by `prepare`. */
  const listFromDisk = <T extends "skill">(
    type: T,
    configured: Readonly<Record<string, ConfiguredRecordRow>>,
    prepare: (baseDir: string) => void = () => undefined,
  ) =>
    Effect.acquireUseRelease(
      Effect.sync(() => nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-disk-refs-"))),
      (baseDir) =>
        Effect.gen(function* () {
          prepare(baseDir);
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(path, baseDir), {
            owner: handle("@acme"),
          });
          const records = yield* WorkspaceRecords;
          return yield* listMaterializableFromDisk({
            type,
            records,
            configured,
            env: { fs, path, scope: "project", layout },
          });
        }).pipe(Effect.provide(WorkspaceReadTest({ baseDir }))),
      (baseDir) => Effect.sync(() => nodeFs.rmSync(baseDir, { recursive: true, force: true })),
    ).pipe(Effect.provide(NodeServices.layer));

  it.effect("skips a disabled workspace entry", () =>
    Effect.gen(function* () {
      const refs = yield* listFromDisk(
        "skill",
        {
          review: configuredRow({
            type: "skill",
            name: "review",
            source: "workspace",
            enabled: false,
          }),
        },
        writeAuthoredSkill,
      );
      expect(refs).toEqual([]);
    }),
  );
});
