import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { afterEach, beforeEach } from "vitest";
import {
  MockWorkspaceTransactionScope,
  WorkspaceReadTest,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { handle } from "../test-helpers.js";
import type { EditPackDependenciesOperation } from "./edit-pack-dependencies.js";
import { editPackDependencies } from "./edit-pack-dependencies.js";

/** The owned workspace read ports and transaction scope over a real filesystem. */
const withServices = (axmDir: string) =>
  Layer.mergeAll(
    WorkspaceReadTest({
      baseDir: path.dirname(axmDir),
      runtimeDir: axmDir,
      settings: {
        owner: handle("@myorg"),
        packs: { "my-pack": { source: "workspace", enabled: true } },
      },
    }),
    MockWorkspaceTransactionScope(axmDir),
  ).pipe(Layer.provideMerge(NativePlatformTest));

/** An addition prepared from the pack manifest text `text`. */
const addOp = (
  text: string,
  additions: Readonly<Record<string, string>>,
): EditPackDependenciesOperation => ({
  name: "edit-pack-dependencies",
  args: {
    packName: "my-pack",
    packOwner: handle("@myorg"),
    edit: { _tag: "Add", additions },
    prepared: { text, manifest: Schema.decodeUnknownSync(PackManifestSchema)(JSON.parse(text)) },
  },
});

describe("editPackDependencies", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "edit-pack-dependencies-")));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.effect("refuses a second change prepared from the same text after the first is written", () =>
    Effect.gen(function* () {
      const base = path.join(tmpDir, "project");
      const axmDir = path.join(base, ".axm");
      const packDir = path.join(base, "packs", "my-pack");
      fs.mkdirSync(axmDir, { recursive: true });
      fs.mkdirSync(packDir, { recursive: true });
      const manifestPath = path.join(packDir, "pack.json");
      const content =
        JSON.stringify(
          { owner: "@myorg", type: "pack", name: "my-pack", version: "0.0.1", dependencies: {} },
          null,
          2,
        ) + "\n";
      fs.writeFileSync(manifestPath, content);

      const first = yield* editPackDependencies(
        addOp(content, { "@acme/skills/first": "^1.0.0" }),
      ).pipe(Effect.provide(withServices(axmDir)));
      const written = fs.readFileSync(manifestPath, "utf-8");
      const second = yield* editPackDependencies(
        addOp(content, { "@acme/skills/second": "^1.0.0" }),
      ).pipe(
        Effect.provide(withServices(axmDir)),
        Effect.catch((e) => Effect.succeed({ result: "error" as const, message: e.detail })),
      );

      expect(first.result).toBe("success");
      expect(second).toEqual({
        result: "error",
        message: "Pack manifest is stale — it was modified since the plan was created",
      });
      expect(fs.readFileSync(manifestPath, "utf-8")).toBe(written);
    }),
  );
});
