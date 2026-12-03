import * as nodeFs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import { expect, it } from "@effect/vitest";
import {
  decodeExtensionNameSync,
  decodeHandleSync,
} from "@agentxm/extension-model/unstable/extensions";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import type { RegistrySkillRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { testRegistryEndpoint } from "@agentxm/registry-client/testing";
import { NativePlatformTest } from "../../locations/testing.js";
import { LOCKFILE_VERSION, type Lockfile } from "../../workspace-state/index.js";
import { WorkspaceReadTest, makeRegistrySkillLockEntry } from "../../workspace-state/testing.js";
import { makeSpecContext, makeSpecWorkspace } from "./__tests__/plan-spec-support.js";
import { preflightPackagePlacement } from "./package-placement.js";

const ref = (version: string): RegistrySkillRef => ({
  type: "skill",
  refType: "registry",
  name: decodeExtensionNameSync("review"),
  owner: decodeHandleSync("@acme"),
  version: decodeVersionSync(version),
  skill: {
    name: decodeExtensionNameSync("review"),
    description: Option.none(),
    metadata: Option.none(),
  },
  integrity: Option.some(`sha512-${"A".repeat(86)}==`),
  publisherBindingId: "publisher-1",
  packages: [],
  source: { type: "registry", name: "test", location: testRegistryEndpoint, owner: Option.none() },
});

it.effect("rejects two acquired snapshots for one retained package", () =>
  Effect.gen(function* () {
    const workspace = yield* makeSpecWorkspace("axm-placement-");
    const context = makeSpecContext(workspace.workspaceDir);
    const error = yield* preflightPackagePlacement([ref("1.0.0"), ref("1.1.0")], []).pipe(
      Effect.flip,
      Effect.provide(context.layer),
    );
    expect(error).toMatchObject({
      category: "conflict",
      detail: expect.stringContaining("disagree on the snapshot"),
    });
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect("refuses a package whose destination overlaps another through a symlink alias", () =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const workspace = yield* makeSpecWorkspace("axm-placement-");
    // Physical spelling, so the lexical and resolved destination paths coincide on every host.
    const root = nodeFs.realpathSync(workspace.root);
    const registryRoot = path.join(root, "agent_extensions", "registry.example.test");
    const review = path.join(registryRoot, "@acme", "skills", "review");
    const alias = path.join(registryRoot, "@other", "skills", "review");
    nodeFs.mkdirSync(review, { recursive: true });
    nodeFs.mkdirSync(nodePath.dirname(alias), { recursive: true });
    nodeFs.symlinkSync(review, alias);
    const acceptedReview = {
      lockfileVersion: LOCKFILE_VERSION,
      skills: {
        review: makeRegistrySkillLockEntry({
          owner: decodeHandleSync("@acme"),
          name: "review",
          endpoint: testRegistryEndpoint,
        }),
      },
    } satisfies Lockfile;
    const outcome = yield* preflightPackagePlacement(
      [ref("1.0.0"), { ...ref("1.0.0"), owner: decodeHandleSync("@other") }],
      [],
    ).pipe(
      Effect.provide(
        WorkspaceReadTest({
          baseDir: root,
          runtimeDir: path.join(root, ".axm"),
          lockfile: acceptedReview,
        }),
      ),
      Effect.result,
    );
    expect(Result.isFailure(outcome) && outcome.failure).toMatchObject({
      category: "conflict",
      detail: expect.stringContaining("overlap through filesystem aliases"),
    });
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
