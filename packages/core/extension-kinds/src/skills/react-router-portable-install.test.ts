import * as fs from "node:fs";
import {
  UNCONSTRAINED_DESIRED_NODE,
  computeSourceHash,
  computePackageContentHash,
  observeCanonicalExtensionCapturing,
  resolveProjectWorkspaceLayout,
} from "@agentxm/workspace-kernel/workspace-state";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { NativeWriteAuthorityPermissive } from "@agentxm/workspace-kernel/agent-adapters/testing";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import type { GitSource } from "@agentxm/extension-model/unstable/sources/types";
import { acceptedResolutionFor } from "@agentxm/workspace-kernel/materialization";
import { extensionName } from "@agentxm/workspace-kernel/workspace-state/testing";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import type { GitHostedSkillRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { materializeSkillCanonicalReadingSkillMd } from "./materialization.js";
import {
  runWorkspaceTransaction,
  WorkspaceTransactionScopeTest,
} from "@agentxm/workspace-kernel/settlement/testing";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";

const portableRef = (sourceRoot: string, sourcePath: string) => {
  const source = {
    type: "git",
    url: new URL("https://github.com/remix-run/react-router.git"),
    ref: Option.some("main"),
    subPath: Option.some(sourcePath),
  } satisfies GitSource;
  return {
    type: "skill",
    refType: "git-hosted",
    source,
    name: extensionName("react-router"),
    sourcePath,
    portable: true,
    location: pathToFileURL(sourceRoot).href,
    gitTreeSha: "tree",
    gitCommitSha: "commit",
    skill: {
      name: extensionName("react-router"),
      description: Option.some("React Router guidance"),
      metadata: Option.none(),
    },
  } satisfies GitHostedSkillRef;
};

describe("portable React Router skill acquisition", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "react-router-skill-")));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect.each([false, true])(
    "external Skill acquisition validates the streamed bytes before publication with a changed manifest %s",
    (change) =>
      Effect.gen(function* () {
        const real = yield* FileSystem.FileSystem;
        const paths = yield* Path.Path;
        const sourcePath = "component";
        const sourceRoot = path.join(tempDir, "checkout", sourcePath);
        yield* real.makeDirectory(sourceRoot, { recursive: true });
        const ref = portableRef(sourceRoot, sourcePath);
        const manifest = path.join(sourceRoot, "skill.json");
        const body = path.join(sourceRoot, "SKILL.md");
        const text = (official: boolean) =>
          JSON.stringify({
            owner: official ? "@agentxm" : "@example",
            name: official ? "axm" : "react-router",
            type: "skill",
            version: "1.0.0",
          });
        yield* real.writeFileString(manifest, text(false));
        yield* real.writeFileString(body, "---\nname: react-router\ndescription: guide\n---\n");
        const reads: string[] = [];
        const port = FileSystem.make({
          ...real,
          open: (file, options) =>
            Effect.gen(function* () {
              if (file === manifest || file === body) reads.push(file);
              if (file === manifest && change) yield* real.writeFileString(file, text(true));
              return yield* real.open(file, options);
            }),
          readFile: (file) =>
            real.readFile(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === manifest || file === body) reads.push(file);
                }),
              ),
            ),
        });
        const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(paths, tempDir), {
          agents: [],
        });
        const result = yield* runWorkspaceTransaction({
          transition: materializeSkillCanonicalReadingSkillMd({
            ref,
            sanitizedName: "react-router",
            baseDir: tempDir,
            layout,
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(tempDir, ".axm"),
              settingsPath: path.join(tempDir, "axm.json"),
              lockPath: path.join(tempDir, "axm.lock"),
            }).pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port))),
          ),
          Effect.result,
        );
        expect(reads.sort()).toEqual([manifest, body].sort());
        const canonical = path.join(
          tempDir,
          "agent_extensions",
          "github.com",
          "remix-run",
          "react-router",
          sourcePath,
        );
        if (change) {
          expect(result).toMatchObject({
            _tag: "Failure",
            failure: { _tag: "AxmSkillIncompatible" },
          });
          expect(yield* real.exists(canonical)).toBe(false);
        } else {
          expect(result).toMatchObject({ _tag: "Success" });
          expect(yield* real.readFileString(path.join(canonical, "skill.json"))).toBe(text(false));
        }
      }).pipe(
        Effect.provide(
          Layer.merge(
            NativeWriteAuthorityPermissive,
            Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NativePlatformTest),
          ),
        ),
      ),
  );

  it.effect("preserves the full portable tree under its source-qualified canonical path", () =>
    Effect.gen(function* () {
      const pathService = yield* Path.Path;
      const sourcePath = ".agents/skills/react-router";
      const sourceRoot = path.join(tempDir, "checkout", sourcePath);
      fs.mkdirSync(path.join(sourceRoot, "references"), { recursive: true });
      fs.writeFileSync(
        path.join(sourceRoot, "SKILL.md"),
        "---\nname: react-router\ndescription: React Router guidance\n---\n\n# React Router\n",
      );
      fs.writeFileSync(path.join(sourceRoot, "references", "framework.md"), "# Framework\n");

      const ref = portableRef(sourceRoot, sourcePath);
      const { source } = ref;
      const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(pathService, tempDir), {
        agents: [],
      });
      const { materialized, skillMd } = yield* runWorkspaceTransaction({
        transition: materializeSkillCanonicalReadingSkillMd({
          ref,
          sanitizedName: "react-router",
          baseDir: tempDir,
          layout,
        }),
        validate: () => Effect.void,
      }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir: path.join(tempDir, ".axm"),
            settingsPath: path.join(tempDir, "axm.json"),
            lockPath: path.join(tempDir, "axm.lock"),
          }),
        ),
      );
      const canonical = path.join(
        tempDir,
        "agent_extensions",
        "github.com",
        "remix-run",
        "react-router",
        ".agents",
        "skills",
        "react-router",
      );

      expect(materialized.skillSrcPath).toBe(canonical);
      const body = path.join(canonical, "SKILL.md");
      const recorder = yield* FileSystemRecorder;
      expect(recorder.contentReads(body)).toBe(1);
      expect(Option.isSome(skillMd) && skillMd.value.path).toBe(body);
      expect(materialized.publishedFiles?.get("SKILL.md")).toEqual(
        new Uint8Array(fs.readFileSync(body)),
      );
      if (!materialized.publishedFiles)
        return expect.unreachable("Expected the published portable body");
      const advisory = yield* computePackageContentHash(canonical, {
        regularFiles: materialized.publishedFiles,
      });
      expect(recorder.contentReads(body)).toBe(1);
      expect(yield* computePackageContentHash(canonical)).toBe(advisory);
      expect(recorder.contentReads(body)).toBe(2);
      expect(fs.readFileSync(path.join(canonical, "SKILL.md"), "utf8")).toContain("# React Router");
      expect(fs.readFileSync(path.join(canonical, "references", "framework.md"), "utf8")).toBe(
        "# Framework\n",
      );
      expect(fs.existsSync(path.join(canonical, "skill.json"))).toBe(false);

      if (materialized.treeIntegrity === undefined) {
        return yield* Effect.die("Expected acquired tree integrity");
      }
      const resolution = yield* acceptedResolutionFor({
        ref,
        acquired: Option.some({
          sourceHash: yield* computeSourceHash("react-router-content"),
          treeIntegrity: materialized.treeIntegrity,
          workspaceRelativeLocalSourcePath: Option.none(),
        }),
      });
      const lockEntry = Option.getOrUndefined(resolution)?.entry;
      expect(lockEntry).toMatchObject({
        source: {
          type: "git",
          url: new URL("https://github.com/remix-run/react-router.git"),
          path: sourcePath,
          revision: "main",
        },
        identity: { name: "react-router" },
      });
      expect(lockEntry?.identity).not.toHaveProperty("owner");

      const observed = (yield* observeCanonicalExtensionCapturing({
        layout,
        desired: {
          type: "skill",
          name: "react-router",
          identity: { authority: "git", locator: printSourceParams(source) },
          source: printSourceParams(source),
          enabled: true,
          constraint: UNCONSTRAINED_DESIRED_NODE,
          origins: [{ type: "settings", source: printSourceParams(source), enabled: true }],
        },
        accepted: lockEntry,
      })).observation;
      expect(observed.status).toBe("usable");
      expect(observed.path).toBe(canonical);
      // A retained checkout was never streamed into this decision. Its current
      // source must independently pass compatibility beside the accepted tree.
      fs.writeFileSync(
        path.join(sourceRoot, "skill.json"),
        JSON.stringify({ owner: "@agentxm", type: "skill", name: "axm", version: "1.0.0" }),
      );
      const refused = yield* materializeSkillCanonicalReadingSkillMd({
        ref,
        sanitizedName: "react-router",
        baseDir: tempDir,
        layout,
        reuse: { force: false, accepted: Option.map(resolution, (row) => row.entry) },
      }).pipe(Effect.flip);
      expect(refused).toMatchObject({ _tag: "AxmSkillIncompatible" });
      expect(fs.existsSync(path.join(canonical, "skill.json"))).toBe(false);
    }).pipe(
      Effect.provide(
        Layer.merge(
          NativeWriteAuthorityPermissive,
          Layer.provideMerge(
            RegistryTransportTest(FetchHttpClient.layer),
            Layer.merge(NativePlatformTest, layerRecordingFileSystem(NodeServices.layer)),
          ),
        ),
      ),
    ),
  );
});
