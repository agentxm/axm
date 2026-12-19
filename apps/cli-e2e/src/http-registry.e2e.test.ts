import { createTempDir } from "@agentxm/client-e2e-utils";
import { configuredRegistryFixturePath } from "./test-support/retained-paths.js";
import * as Effect from "effect/Effect";
import { runCliUntil } from "./e2e/interruption.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";

import { startHttpRegistry } from "@agentxm/client-e2e-utils/http-registry";
import { runCli } from "./utils.js";
import { initRegistryWorkspace, publishExtension } from "./test-support/registry-workspace.js";

/**
 * Publish and install over the HTTP registry transport.
 *
 * Every other install suite drives a `file://` registry, which skips the remote
 * client entirely: no bearer token, no `PUT` upload, no JSON index decode. A
 * regression in that path would only show up against a deployed registry. These
 * rows run the same flows against a local HTTP server instead.
 */

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog;
 * cli-e2e deliberately has no code dependency on the specifications package.
 */
export const executionBinding = {
  requirements: [
    "cli/update/advances-resolution-within-intent",
    "cli/list/assesses-updates-through-recorded-registry",
    "cli/publish/preview-is-pure",
    "source-resolution/locator-grammar-is-stable",
  ],
  boundary: "process",
  rationale:
    "Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.",
} as const;

const OWNER = "@test";
const TOKEN = "e2e-test-token";

const registryEnv = (_location: string): Record<string, string> => ({ AXM_TOKEN: TOKEN });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const settingsPathIn = (workspacePath: string) => path.join(workspacePath, "axm.json");

const configureMinimumReleaseAge = (workspacePath: string, value: string) => {
  const settingsPath = settingsPathIn(workspacePath);
  const settings: unknown = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  if (!isRecord(settings)) throw new Error("Expected settings object");
  settings["minimumReleaseAge"] = value;
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
};

const structuredPlanDocument = (stdout: string): Record<string, unknown> => {
  const output: unknown = JSON.parse(stdout);
  if (!isRecord(output) || !isRecord(output["result"])) {
    throw new Error("Expected structured plan result");
  }
  return output;
};

/** Publish one skill through the same CLI fixture as file-registry examples. */
const scaffoldAndPublish = (location: string, name: string) =>
  publishExtension({ registryLocation: location, owner: OWNER, plural: "skills", name });

describe("HTTP registry transport", () => {
  it("publishes a skill over the HTTP registry transport", async () => {
    const registry = await startHttpRegistry();
    const name = "http-skill";

    try {
      await scaffoldAndPublish(registry.url, name);

      const [record] = registry.publishes;
      expect(registry.publishes).toHaveLength(1);
      expect(record?.owner).toBe(OWNER);
      expect(record?.plural).toBe("skills");
      expect(record?.name).toBe(name);
      expect(record?.integrity.startsWith("sha512-")).toBe(true);
      expect(record?.contentType).toBe("application/zip");
      expect(record?.authorization).toBe(`Bearer ${TOKEN}`);
      expect(record?.ifMatch).toMatch(/^"e2e-[a-f0-9]{64}"$/);
      expect(record?.publicationSetDigest).toMatch(/^[a-f0-9]{64}$/);
      expect(record?.publicationDescriptorDigest).toMatch(/^[a-f0-9]{64}$/);
      expect(record?.byteLength).toBeGreaterThan(0);

      expect(registry.requests).toContainEqual(
        expect.objectContaining({
          method: "GET",
          path: `/v1/owners/${encodeURIComponent(OWNER)}`,
          status: 200,
        }),
      );

      // The upload really went over the remote transport, at the versioned
      // path — not through a file:// shortcut.
      expect(registry.requests).toContainEqual(
        expect.objectContaining({
          method: "POST",
          path: "/v1/publish-previews",
          status: 200,
        }),
      );
      expect(registry.requests).toContainEqual(
        expect.objectContaining({
          method: "PUT",
          path: `/v1/extensions/${encodeURIComponent(OWNER)}/skills/${name}/${record?.version ?? ""}`,
          status: 201,
        }),
      );
    } finally {
      await registry.close();
    }
  });

  it("agrees on withdrawal, availability, root holdback and explicit targeted bypass", async () => {
    const registry = await startHttpRegistry();
    const publisher = createTempDir();
    const consumer = createTempDir();
    const env = registryEnv(registry.url);

    try {
      await initRegistryWorkspace({
        path: publisher.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const created = await runCli(["skills", "new", "review", "--owner", OWNER], {
        cwd: publisher.path,
        env,
      });
      expect(created.exitCode, created.stderr).toBe(0);
      const firstPublish = await runCli(["skills", "publish", `${OWNER}/skills/review`], {
        cwd: publisher.path,
        env,
      });
      expect(firstPublish.exitCode, firstPublish.stderr).toBe(0);

      await initRegistryWorkspace({
        path: consumer.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const installed = await runCli(["install", `${OWNER}/skills/review`], {
        cwd: consumer.path,
        env,
      });
      expect(installed.exitCode, installed.stderr).toBe(0);
      const query = async () => {
        const before = snapshotTree(consumer.path);
        const offset = registry.requests.length;
        const listed = await runCli(["list", "--outdated", "--json"], { cwd: consumer.path, env });
        expect(listed.exitCode, listed.stderr).toBe(0);
        expect(snapshotTree(consumer.path)).toEqual(before);
        expect(registry.requests.slice(offset).map(({ path }) => path)).toEqual([
          "/v1/resolutions",
        ]);
        return structuredPlanDocument(listed.stdout)["result"];
      };
      const current = registry.publishes[0]?.version;
      if (current === undefined) throw new Error("Expected initial Registry release");
      registry.copyVersion(OWNER, "skills", "review", current, "0.1.1");
      registry.yank(OWNER, "skills", "review", "0.1.1");
      expect(await query()).toMatchObject({ items: [], count: 0 });
      const unchanged = await runCli(["update", "--preview", "--json"], {
        cwd: consumer.path,
        env,
      });
      expect(unchanged.exitCode, unchanged.stderr).toBe(0);
      expect(structuredPlanDocument(unchanged.stdout)["result"]).toMatchObject({
        proposalCounts: { changing: 0 },
      });
      configureMinimumReleaseAge(consumer.path, "365d");

      const bumped = await runCli(["version", `${OWNER}/skills/review`, "minor"], {
        cwd: publisher.path,
        env,
      });
      expect(bumped.exitCode, bumped.stderr).toBe(0);
      const secondPublish = await runCli(["skills", "publish", `${OWNER}/skills/review`], {
        cwd: publisher.path,
        env,
      });
      expect(secondPublish.exitCode, secondPublish.stderr).toBe(0);
      const secondPublished = registry.publishes[1];
      if (secondPublished === undefined) throw new Error("Expected second published skill version");

      registry.copyVersion(OWNER, "skills", "review", current, "9.0.0");
      registry.yank(OWNER, "skills", "review", "9.0.0");
      expect(await query()).toMatchObject({
        items: [
          {
            assessment: {
              state: "held",
              selectedVersion: current,
              holdback: { version: secondPublished.version, eligibleAt: expect.any(String) },
            },
          },
        ],
      });
      const human = await runCli(["list", "--outdated"], { cwd: consumer.path, env });
      expect(human.exitCode, human.stderr).toBe(0);
      expect(human.stdout).toContain("held until");
      expect(human.stdout).not.toContain("available");

      const root = await runCli(["update", "--json"], { cwd: consumer.path, env });
      expect(root.exitCode, `${root.stderr}\n${root.stdout}`).toBe(0);
      expect(structuredPlanDocument(root.stdout)).toMatchObject({
        outcome: "no-op",
        result: {
          holdbackCount: 1,
          holdbacks: [
            { target: `${OWNER}/skills/review`, candidateVersion: secondPublished.version },
          ],
        },
      });

      configureMinimumReleaseAge(consumer.path, "0s");
      expect(await query()).toMatchObject({
        items: [{ assessment: { state: "available", selectedVersion: secondPublished.version } }],
      });
      const preview = await runCli(["update", "--preview", "--json"], { cwd: consumer.path, env });
      expect(preview.exitCode, preview.stderr).toBe(0);
      expect(structuredPlanDocument(preview.stdout)["result"]).toMatchObject({
        proposalCounts: { changing: 1 },
        units: expect.arrayContaining([expect.objectContaining({ proposal: "updated" })]),
      });
      configureMinimumReleaseAge(consumer.path, "365d");
      const bypass = await runCli(
        ["update", `${OWNER}/skills/review`, "--ignore-release-age", "--json"],
        { cwd: consumer.path, env },
      );
      expect(bypass.exitCode, `${bypass.stderr}\n${bypass.stdout}`).toBe(0);
      expect(structuredPlanDocument(bypass.stdout)).toMatchObject({
        outcome: "applied",
        result: {
          releaseAgeBypassCount: 1,
          releaseAgeBypasses: [
            {
              admission: "admitted",
              target: `${OWNER}/skills/review`,
              candidateVersion: secondPublished.version,
            },
          ],
        },
      });
      expect(await query()).toMatchObject({ items: [], count: 0 });
    } finally {
      publisher.cleanup();
      consumer.cleanup();
      await registry.close();
    }
  });

  // An admitted preview that omits the candidate must not authorize its upload.
  it("fails closed without uploading when the publish preview is incomplete", async () => {
    const registry = await startHttpRegistry({ publishPreviewMode: "incomplete" });
    const workspace = createTempDir();

    try {
      await initRegistryWorkspace({
        path: workspace.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const created = await runCli(["skills", "new", "blocked-incomplete", "--owner", OWNER], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(created.exitCode, created.stderr).toBe(0);

      const published = await runCli(
        ["skills", "publish", `${OWNER}/skills/blocked-incomplete`, "--json"],
        { cwd: workspace.path, env: registryEnv(registry.url) },
      );
      expect(published.exitCode).not.toBe(0);
      expect(registry.publishes).toHaveLength(0);
      const output: unknown = JSON.parse(published.stdout);
      if (!isRecord(output) || !isRecord(output["result"])) {
        throw new Error("Expected structured failed publish output");
      }
      expect(output["ok"]).toBe(false);
      const execution = output["result"]["execution"];
      if (!isRecord(execution)) throw new Error("Expected publish execution result");
      const results = execution["outcomes"];
      if (!Array.isArray(results) || !isRecord(results[0])) {
        throw new Error("Expected one failed publish result item");
      }
      expect(results[0]["status"]).toBe("blocked");
    } finally {
      await registry.close();
      workspace.cleanup();
    }
  });

  it("root publish uploads selected pack dependencies before the pack", async () => {
    const registry = await startHttpRegistry({
      enforcePackDependencies: true,
      publishDelayMsByPlural: { skills: 50 },
    });
    const workspace = createTempDir();

    try {
      await initRegistryWorkspace({
        path: workspace.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const createdSkill = await runCli(["skills", "new", "pack-member", "--owner", OWNER], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(createdSkill.exitCode, createdSkill.stderr).toBe(0);
      const createdPack = await runCli(["packs", "new", "ordered-pack", "--owner", OWNER], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(createdPack.exitCode, createdPack.stderr).toBe(0);
      const added = await runCli(["packs", "add", "ordered-pack", `${OWNER}/skills/pack-member`], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(added.exitCode, added.stderr).toBe(0);

      const published = await runCli(["publish", "--owner", OWNER, "--json"], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });

      expect(published.exitCode, `${published.stderr}\n${published.stdout}`).toBe(0);
      expect(registry.publishes.map((entry) => `${entry.plural}/${entry.name}`)).toEqual([
        "skills/pack-member",
        "packs/ordered-pack",
      ]);
    } finally {
      await registry.close();
      workspace.cleanup();
    }
  });

  it("settles a transient pre-commit failure with one exact replay", async () => {
    const registry = await startHttpRegistry({ failPublishOnce: ["skills/retry-second"] });
    const workspace = createTempDir();

    try {
      await initRegistryWorkspace({
        path: workspace.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const created = await runCli(["skills", "new", "retry-second", "--owner", OWNER], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(created.exitCode, created.stderr).toBe(0);

      const initial = await runCli(["publish", `${OWNER}/skills/retry-second`, "--json"], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(initial.exitCode, initial.stderr).toBe(0);
      expect(registry.publishes).toHaveLength(1);
      expect(JSON.parse(initial.stdout).result.execution).toMatchObject({
        outcomes: [{ name: "retry-second", status: "success", settlement: "replay" }],
      });
    } finally {
      await registry.close();
      workspace.cleanup();
    }
  });

  it("settles a committed upload after connection loss without replaying it", async () => {
    const registry = await startHttpRegistry({
      commitThenDisconnectPublishOnce: ["skills/settled-loss"],
    });
    const workspace = createTempDir();
    try {
      await initRegistryWorkspace({
        path: workspace.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const created = await runCli(["skills", "new", "settled-loss", "--owner", OWNER], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(created.exitCode, created.stdout + created.stderr).toBe(0);
      const published = await runCli(["publish", `${OWNER}/skills/settled-loss`, "--json"], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(
        published.exitCode,
        published.stdout +
          published.stderr +
          JSON.stringify(
            registry.requests.map(({ method, path, status }) => ({ method, path, status })),
          ),
      ).toBe(0);
      expect(JSON.parse(published.stdout).result.execution.outcomes).toMatchObject([
        { name: "settled-loss", status: "success", settlement: "readback" },
      ]);
      expect(registry.publishes).toHaveLength(1);
      expect(registry.requests.filter((request) => request.method === "PUT")).toHaveLength(1);
    } finally {
      workspace.cleanup();
      await registry.close();
    }
  });

  // The registry stores the version but its response never arrives, and the
  // interruption lands in exactly that window. Only evidenced states may be
  // reported: the upload's outcome is indeterminate, and the credential-free
  // recovery command skips the committed version as already published instead
  // of blindly re-uploading a replay-unsafe mutation.
  it("C-15: reports an indeterminate outcome when the registry commits before its response", async () => {
    const registry = await startHttpRegistry({
      commitThenHangPublishOnce: ["skills/ambiguous"],
    });
    const workspace = createTempDir();
    const userHome = createTempDir();

    try {
      await initRegistryWorkspace({
        path: workspace.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const created = await runCli(["skills", "new", "ambiguous", "--owner", OWNER], {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(created.exitCode, created.stderr).toBe(0);

      const hung = registry.nextHungPublish();
      const interrupted = await runCliUntil(["publish", `${OWNER}/skills/ambiguous`, "--json"], {
        cwd: workspace.path,
        userHome: userHome.path,
        env: registryEnv(registry.url),
        signalWhen: Effect.tryPromise(() => hung),
        signal: "SIGINT",
      });
      expect(interrupted.code, interrupted.stdout + interrupted.stderr).toBe(130);
      // The registry committed the version even though no response was
      // recorded on the client.
      expect(registry.publishes).toHaveLength(1);

      const output: unknown = JSON.parse(interrupted.stdout);
      if (!isRecord(output) || !isRecord(output["result"])) {
        throw new Error("Expected an interrupted publish result document");
      }
      const result = output["result"];
      expect(result["contract"]).toBe("publish-result-v3");
      expect(result["interruption"]).toEqual({ signal: "SIGINT" });
      expect(result["execution"]).toMatchObject({
        status: "partial",
        outcomes: [
          {
            name: "ambiguous",
            action: "publish",
            status: "unknown",
            reason: "interrupted",
          },
        ],
      });
      expect(result["counts"]).toMatchObject({ published: 0, failed: 0, unknown: 1 });
      expect(registry.requestStarts.filter((request) => request.method === "PUT")).toHaveLength(1);
      const recovery = result["recovery"];
      if (!isRecord(recovery) || typeof recovery["cmd"] !== "string") {
        throw new Error("Expected a credential-free recovery command");
      }
      expect(recovery["cmd"]).toContain("axm publish");
      expect(recovery["remainingItems"]).toEqual([`${OWNER}/skills/ambiguous`]);

      // The recovery run skips the committed version as already published
      // instead of re-uploading: no second publish reaches the registry.
      const recoveryArgs = recovery["cmd"].split(" ").slice(1);
      const recovered = await runCli(recoveryArgs, {
        cwd: workspace.path,
        env: registryEnv(registry.url),
      });
      expect(recovered.exitCode, recovered.stderr).toBe(0);
      expect(registry.publishes).toHaveLength(1);
      expect(registry.requestStarts.filter((request) => request.method === "PUT")).toHaveLength(1);
      expect(JSON.parse(recovered.stdout).result.counts).toMatchObject({
        published: 0,
        alreadyPublished: 1,
        failed: 0,
        unknown: 0,
      });
    } finally {
      userHome.cleanup();
      workspace.cleanup();
      await registry.close();
    }
  });

  it("materializes an HTTP install exactly like the same package installed from file://", async () => {
    const registry = await startHttpRegistry();
    const fileRegistry = createTempDir("axm-registry-");
    const httpWorkspace = createTempDir();
    const fileWorkspace = createTempDir();
    const name = "transport-parity";
    const fqn = `${OWNER}/skills/${name}`;

    try {
      await scaffoldAndPublish(registry.url, name);
      await scaffoldAndPublish(`file://${fileRegistry.path}`, name);

      await initRegistryWorkspace({
        path: httpWorkspace.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      await initRegistryWorkspace({
        path: fileWorkspace.path,
        location: `file://${fileRegistry.path}`,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });

      const httpInstall = await runCli(["install", fqn], {
        cwd: httpWorkspace.path,
        env: registryEnv(registry.url),
      });
      const fileInstall = await runCli(["install", fqn], {
        cwd: fileWorkspace.path,
        env: registryEnv(`file://${fileRegistry.path}`),
      });

      expect(httpInstall.exitCode, httpInstall.stderr).toBe(0);
      expect(fileInstall.exitCode).toBe(httpInstall.exitCode);

      const extensionDir = (workspacePath: string) =>
        configuredRegistryFixturePath(workspacePath, OWNER, "skills", name);

      expect(snapshotTree(extensionDir(httpWorkspace.path))).toEqual(
        snapshotTree(extensionDir(fileWorkspace.path)),
      );
    } finally {
      await registry.close();
      fileRegistry.cleanup();
      httpWorkspace.cleanup();
      fileWorkspace.cleanup();
    }
  });

  it("authenticates private install reads with the configured token", async () => {
    const registry = await startHttpRegistry();
    const publisher = createTempDir();
    const consumer = createTempDir();
    const name = "private-install";
    const fqn = `${OWNER}/skills/${name}`;
    const env = registryEnv(registry.url);

    try {
      await initRegistryWorkspace({
        path: publisher.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });
      const created = await runCli(["skills", "new", name, "--owner", OWNER], {
        cwd: publisher.path,
        env,
      });
      expect(created.exitCode, created.stderr).toBe(0);
      const firstPublish = await runCli(["skills", "publish", fqn, "--visibility", "private"], {
        cwd: publisher.path,
        env,
      });
      expect(firstPublish.exitCode, firstPublish.stderr).toBe(0);
      const firstVersion = registry.publishes[0]?.version;
      if (firstVersion === undefined) throw new Error("Expected a published private version");
      // The requested private visibility reaches the registry on the upload.
      expect(registry.publishes[0]?.requestedVisibility).toBe("private");

      registry.copyVersion(OWNER, "skills", name, firstVersion, "2.0.0");
      registry.copyVersion(OWNER, "skills", name, firstVersion, "3.0.0");
      registry.yank(OWNER, "skills", name, "3.0.0");

      await initRegistryWorkspace({
        path: consumer.path,
        location: registry.url,
        owner: OWNER,
        minimumReleaseAge: "0s",
      });

      const requestOffset = registry.requests.length;
      const latest = await runCli(["install", fqn], { cwd: consumer.path, env });
      expect(latest.exitCode, latest.stderr).toBe(0);
      expect(registry.requests.slice(requestOffset)).toContainEqual(
        expect.objectContaining({
          path: `/v1/extensions/${encodeURIComponent(OWNER)}/skills/${name}/2.0.0/archive`,
          status: 200,
          authorization: `Bearer ${TOKEN}`,
          userAgent: expect.stringMatching(/^axm-cli\//),
        }),
      );
    } finally {
      publisher.cleanup();
      consumer.cleanup();
      await registry.close();
    }
  });
});
