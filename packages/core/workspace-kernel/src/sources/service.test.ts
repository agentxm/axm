/**
 * SourceHostProviders over real local and Git sources: local Pack members keep
 * their workspace-relative identity, and a Git fetch installs the commit
 * discovery recorded rather than the branch's later head.
 */

import { execSync, type ExecSyncOptions } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import type * as Scope from "effect/Scope";
import { describe, expect, it } from "@effect/vitest";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { FindOptions } from "@agentxm/extension-model/unstable/sources/source-host-provider";
import { ArtifactHttpClient } from "./index.js";
import { handle, makeTestAxmSkillGate, makeTestWorkspaceCatalog } from "./test-helpers.js";
import { RegistryResolutionPolicyTest } from "./testing.js";
import { SourceHostProvidersLive } from "./live.js";
import { SourceHostProviders } from "./service.js";

const defaultFindOptions: FindOptions = {
  names: [],
  type: "skill",
  owner: Option.none(),
  versionRange: Option.none(),
};

/** Run an effect with SourceHostProviders service and NodeContext wired up. */
const runWithService = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    SourceHostProviders | FileSystem.FileSystem | Path.Path | Scope.Scope
  >,
  workspaceRoot = "/tmp/test-workspace",
) => {
  const spLayer = SourceHostProvidersLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        makeTestWorkspaceCatalog({ sources: [], workspaceRoot }),
        makeTestAxmSkillGate(),
        RegistryResolutionPolicyTest,
        Layer.succeed(
          ArtifactHttpClient,
          HttpClient.make(() => Effect.die("Unexpected HTTP artifact request")),
        ),
      ),
    ),
    Layer.provide(
      Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NodeServices.layer),
    ),
  );
  const fullLayer = Layer.mergeAll(
    spLayer,
    Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NodeServices.layer),
  );
  return effect.pipe(Effect.provide(fullLayer), Effect.scoped);
};

describe("local source workspace resolution", () => {
  it.effect("retains project-relative Pack member source identity", () => {
    const root = mkdtempSync(nodePath.join(tmpdir(), "axm-pack-source-workspace-"));
    const workspaceRoot = nodePath.join(root, "workspace");
    const sourceRoot = nodePath.join(workspaceRoot, "vendor");
    for (const [type, name, directory] of [
      ["skill", "review", "nested/review"],
      ["rule", "guide", "guide"],
      ["pack", "workflow", "workflow"],
    ] as const) {
      const packageRoot = nodePath.join(sourceRoot, directory);
      mkdirSync(nodePath.join(packageRoot, "src"), { recursive: true });
      writeFileSync(
        nodePath.join(packageRoot, `${type}.json`),
        JSON.stringify({
          owner: "@test",
          type,
          name,
          version: "1.0.0",
          ...(type === "pack"
            ? { dependencies: { "@test/skills/review": "*", "@test/rules/guide": "*" } }
            : {}),
        }),
      );
      if (type !== "pack")
        writeFileSync(
          nodePath.join(packageRoot, "src", type === "skill" ? "SKILL.md" : "RULE.md"),
          type === "skill"
            ? "---\nname: review\ndescription: Review code\n---\n# Review\n"
            : "# Guide\n",
        );
    }
    return runWithService(
      Effect.gen(function* () {
        const service = yield* SourceHostProviders;
        const refs = yield* service.find(
          { type: "local", path: "vendor" },
          { ...defaultFindOptions, type: "pack", names: ["workflow"] },
        );
        const pack = refs[0];
        if (pack?.type !== "pack" || pack.refType !== "local")
          return yield* Effect.die("Expected one local Pack");
        expect(pack.sourcePath).toBe("vendor/workflow");
        expect(
          pack.sourceMembers
            .map((member) => (member.refType === "local" ? member.sourcePath : undefined))
            .sort(),
        ).toEqual(["vendor/guide", "vendor/nested/review"]);
      }).pipe(
        Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true })).pipe(Effect.ignore)),
      ),
      workspaceRoot,
    );
  });
});

describe("registry meta-provider owner routing", () => {
  it.effect("filters registry discovery to the requested owner", () => {
    const registryRoot = mkdtempSync(nodePath.join(tmpdir(), "test-registry-"));
    for (const [owner, version] of [
      ["@acme", "1.0.0"],
      ["@other", "2.0.0"],
    ] as const) {
      const skillDir = nodePath.join(registryRoot, "extensions", owner, "skills", "my-skill");
      mkdirSync(skillDir, { recursive: true });
      writeFileSync(
        nodePath.join(skillDir, "index.json"),
        JSON.stringify({
          name: "my-skill",
          owner,
          type: "skill",
          archival: null,
          deprecation: null,
          versions: [
            { version, published: "2025-01-01T00:00:00.000Z", integrity: "sha512-AAAA==" },
          ],
          publisherBindingId: "hbnd_test",
        }),
      );
    }

    return runWithService(
      Effect.gen(function* () {
        const svc = yield* SourceHostProviders;
        const refs = yield* svc.find(
          {
            type: "registry",
            name: "agentxm",
            location: decodeRegistryEndpointSync(`file://${registryRoot}`),
            owner: Option.none(),
          },
          { ...defaultFindOptions, owner: Option.some(handle("@acme")) },
        );
        expect(refs.map((ref) => (ref.refType === "registry" ? ref.owner : ref.refType))).toEqual([
          "@acme",
        ]);
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      ),
    );
  });
});

describe("Git source fetch", () => {
  it.effect("fetches the discovered commit after the remote branch advances", () => {
    const root = mkdtempSync(nodePath.join(tmpdir(), "axm-git-recorded-commit-"));
    const sourceRoot = nodePath.join(root, "source");
    const bareRoot = nodePath.join(root, "source.git");
    mkdirSync(nodePath.join(sourceRoot, "src"), { recursive: true });
    writeFileSync(
      nodePath.join(sourceRoot, "skill.json"),
      JSON.stringify({ owner: "@test", type: "skill", name: "review", version: "1.0.0" }),
    );
    writeFileSync(
      nodePath.join(sourceRoot, "src", "SKILL.md"),
      "---\nname: review\ndescription: Review code\n---\n# Recorded\n",
    );
    const gitOptions: ExecSyncOptions = { cwd: sourceRoot, stdio: "pipe" };
    execSync("git init --initial-branch=main", gitOptions);
    execSync("git config user.email test@example.com", gitOptions);
    execSync("git config user.name Test", gitOptions);
    execSync("git add . && git commit -m recorded", gitOptions);
    execSync(`git clone --bare "${sourceRoot}" "${bareRoot}"`, {
      cwd: root,
      stdio: "pipe",
    });

    return runWithService(
      Effect.gen(function* () {
        const svc = yield* SourceHostProviders;
        const source = {
          type: "git" as const,
          url: pathToFileURL(bareRoot),
          ref: Option.none<string>(),
          subPath: Option.none<string>(),
        };
        const refs = yield* svc.find(source, { ...defaultFindOptions, names: ["review"] });
        const ref = refs.at(0);
        expect(ref?.refType).toBe("git-hosted");
        if (ref?.refType !== "git-hosted") return;

        writeFileSync(
          nodePath.join(sourceRoot, "src", "SKILL.md"),
          "---\nname: review\ndescription: Review code\n---\n# Advanced\n",
        );
        execSync("git add . && git commit -m advanced", gitOptions);
        execSync(`git push "${bareRoot}" HEAD:main`, gitOptions);

        const fetched = yield* svc.fetch(ref);
        expect(readFileSync(nodePath.join(fetched.directory, "src", "SKILL.md"), "utf8")).toContain(
          "# Recorded",
        );
      }).pipe(
        Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true })).pipe(Effect.ignore)),
      ),
    );
  });
});
