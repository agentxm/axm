import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { makeRecordingFileSystem } from "@agentxm/test-support";

import { RegistryClientFactory } from "@agentxm/registry-client";
import { DiscoverExtensions } from "./discover-extensions.js";
import { makeRecordedRegistryPort, registryFactoryForClient } from "./test-helpers.js";
import { makeDiscoveryProject } from "./testing.js";

const writeJson = (root: string, relativePath: string, value: unknown) => {
  const file = nodePath.join(root, relativePath);
  fs.mkdirSync(nodePath.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value)}\n`);
};

const skill = (name: string) => ({ owner: "@acme", type: "skill", name, version: "1.0.0" });

/**
 * A Git repository on `main` with the skill `alpha` and the skill `gamma`
 * under `nested/`; branch `other` adds the skill `delta`.
 */
const makeRepository = () => {
  const root = fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-clone-share-")));
  const git = (args: ReadonlyArray<string>) =>
    execFileSync(
      "git",
      ["-c", "user.name=AXM Test", "-c", "user.email=test@example.invalid", ...args],
      { cwd: root },
    );
  writeJson(root, "skills/alpha/skill.json", skill("alpha"));
  writeJson(root, "nested/gamma/skill.json", skill("gamma"));
  git(["init", "--quiet", "--initial-branch=main"]);
  git(["add", "."]);
  git(["commit", "--quiet", "-m", "fixture"]);
  git(["checkout", "--quiet", "-b", "other"]);
  writeJson(root, "skills/delta/skill.json", skill("delta"));
  git(["add", "."]);
  git(["commit", "--quiet", "-m", "other"]);
  git(["checkout", "--quiet", "main"]);
  return { root, url: pathToFileURL(root).href };
};

interface Recommendation {
  readonly ref: string;
  readonly revision?: string;
  readonly path?: string;
}

/** Discover the recommendations a detected dependency declares from the fixture repository. */
const discoverFrom = (recommendations: ReadonlyArray<Recommendation>) => {
  const project = makeDiscoveryProject();
  const repository = makeRepository();
  project.writeJson("package.json", { dependencies: { react: "18.2.0" } });
  project.writeJson("node_modules/react/package.json", {
    name: "react",
    version: "18.2.0",
    agentExtensions: recommendations.map((recommendation) => ({
      ref: recommendation.ref,
      source: {
        type: "git",
        url: repository.url,
        ...(recommendation.revision === undefined ? {} : { revision: recommendation.revision }),
        ...(recommendation.path === undefined ? {} : { path: recommendation.path }),
      },
    })),
  });
  const registry = makeRecordedRegistryPort(() => ({ body: { results: [] } }));
  return Effect.gen(function* () {
    const client = yield* registry.client;
    const recorder = makeRecordingFileSystem(yield* FileSystem.FileSystem);
    const result = yield* DiscoverExtensions.query({ projectDir: project.root }).pipe(
      Effect.provideService(RegistryClientFactory, registryFactoryForClient(client)),
      Effect.provideService(FileSystem.FileSystem, recorder.fileSystem),
    );
    const clones = recorder.recording
      .calls({ method: "makeTempDirectory" })
      .filter((call) => nodePath.basename(call.path).startsWith("axm-source-discovery-"));
    const resolved = (result.packages[0]?.extensions ?? []).map((entry) => [
      entry.ref,
      entry.resolved,
    ]);
    expect(
      result.document.items[0]?.extensions.map((entry) => [entry.ref, entry.resolved]),
    ).toEqual(resolved);
    return {
      resolved,
      registryRequests: registry.requests.length,
      clones: clones.length,
      retained: clones.filter((call) => fs.existsSync(call.path)).length,
    };
  }).pipe(
    Effect.provide(NodeServices.layer),
    Effect.ensuring(
      Effect.sync(() => {
        project.cleanup();
        fs.rmSync(repository.root, { recursive: true, force: true });
      }),
    ),
  );
};

describe("Discover Git clone sharing", () => {
  it.effect("shares one clone per revision while resolving each recommendation's own path", () =>
    Effect.gen(function* () {
      const outcome = yield* discoverFrom([
        { ref: "@acme/skills/alpha", revision: "main" },
        { ref: "@acme/skills/delta", revision: "other" },
        { ref: "@acme/skills/delta", revision: "main" },
        { ref: "@acme/skills/gamma", revision: "main", path: "nested" },
        { ref: "@acme/skills/gamma", revision: "main", path: "skills" },
      ]);
      expect(outcome).toEqual({
        resolved: [
          ["@acme/skills/alpha", true],
          ["@acme/skills/delta", true],
          ["@acme/skills/delta", false],
          ["@acme/skills/gamma", true],
          ["@acme/skills/gamma", false],
        ],
        registryRequests: 0,
        clones: 2,
        retained: 0,
      });
    }),
  );
});
