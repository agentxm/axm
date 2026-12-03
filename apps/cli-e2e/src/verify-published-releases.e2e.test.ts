import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { startHttpRegistry, type HttpRegistry } from "@agentxm/client-e2e-utils/http-registry";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";
import { makeEnvironmentProcessFixture } from "./test-support/environment-process-fixture.js";
import { initRegistryWorkspace } from "./test-support/registry-workspace.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/verify/evidence-levels-are-independent",
    "cli/verify/verdict-requires-complete-evidence",
    "cli/verify/publish-result-supplies-expectations-only",
    "cli/verify/selection-is-exact-and-explicit",
  ],
  boundary: "process",
  rationale:
    "The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.",
});

const Assessment = Schema.Struct({
  coverage: Schema.Struct({ state: Schema.String, reason: Schema.optionalKey(Schema.String) }),
  conclusion: Schema.String,
  finding: Schema.optionalKey(Schema.String),
  failure: Schema.optionalKey(Schema.Struct({ category: Schema.String })),
});

const VerifyAnswer = Schema.Struct({
  ok: Schema.Boolean,
  mode: Schema.Literal("query"),
  outcome: Schema.Literal("completed"),
  result: Schema.Struct({
    contract: Schema.Literal("release-verification-v1"),
    registry: Schema.Struct({ endpoint: Schema.String, selectedBy: Schema.String }),
    selection: Schema.Struct({
      mode: Schema.String,
      requests: Schema.Array(Schema.Struct({ id: Schema.String, input: Schema.String })),
    }),
    releases: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        requestRefs: Schema.Array(Schema.String),
        expectation: Schema.optionalKey(
          Schema.Struct({ integrity: Schema.String, source: Schema.String }),
        ),
        reported: Schema.optionalKey(Schema.Struct({ participation: Schema.String })),
        observed: Schema.optionalKey(
          Schema.Struct({
            integrity: Schema.String,
            yanked: Schema.Boolean,
            yankedAt: Schema.optionalKey(Schema.String),
          }),
        ),
        presence: Assessment,
        identity: Assessment,
        archive: Assessment,
      }),
    ),
    verdict: Schema.Struct({
      ok: Schema.Boolean,
      reasons: Schema.Array(
        Schema.Struct({
          check: Schema.String,
          code: Schema.String,
          refs: Schema.Array(Schema.String),
        }),
      ),
    }),
  }),
});
const decode = (stdout: string) => Schema.decodeUnknownSync(VerifyAnswer)(JSON.parse(stdout));

const ErrorAnswer = Schema.Struct({ ok: Schema.Literal(false), code: Schema.String });

const satisfied = { coverage: { state: "complete" }, conclusion: "satisfied" };
const unobservedArchive = { coverage: { state: "incomplete" }, conclusion: "unknown" };

/** One release as the Registry recorded it, read from the fixture rather than guessed. */
const publishedRelease = (registry: HttpRegistry, name: string) => {
  const record = registry.publishes.find((entry) => entry.name === name);
  if (record === undefined) throw new Error(`Expected ${name} to be published`);
  return {
    id: `@test/skills/${name}@${record.version}`,
    version: record.version,
    integrity: record.integrity,
  };
};

/** The requests one invocation sent, as method, path and declared purposes. */
const journal = (registry: HttpRegistry) => {
  const requests = registry.requests.length;
  const metadata = registry.metadataPurposes.length;
  return () => ({
    requests: registry.requests.slice(requests),
    purposes: registry.metadataPurposes.slice(metadata).map((purposes) => purposes[0]),
    archives: registry.requests
      .slice(requests)
      .filter((request) => request.path.endsWith("/archive")),
  });
};

describe("verify against an HTTP Registry", () => {
  let registry: HttpRegistry;
  let author: ReturnType<typeof createTempDir>;
  let firstPublish: string;
  const readers: Array<ReturnType<typeof makeEnvironmentProcessFixture>> = [];
  /**
   * A reader whose `test` source is the HTTP Registry. `unreachable` makes the
   * default a loopback origin nothing answers, so any request that falls back
   * to the default Registry fails instead of reaching the recorded one.
   */
  const reader = (defaultRegistry: "test" | "unreachable" = "test") => {
    const fixture = makeEnvironmentProcessFixture();
    fixture.writeProjectSettings({
      agents: [],
      sources: [
        { name: "test", type: "registry", location: registry.url },
        ...(defaultRegistry === "unreachable"
          ? [{ name: "unreachable", type: "registry", location: "http://127.0.0.1:1" }]
          : []),
      ],
      defaultRegistry,
    });
    readers.push(fixture);
    return fixture;
  };

  beforeAll(async () => {
    registry = await startHttpRegistry();
    author = createTempDir();
    await initRegistryWorkspace({ path: author.path, location: registry.url, owner: "@test" });
    const run = (args: ReadonlyArray<string>) =>
      runCli(args, { cwd: author.path, env: { AXM_TOKEN: "e2e-test-token" } });
    const created = await run(["skills", "new", "review", "--owner", "@test"]);
    expect(created.exitCode, created.stdout + created.stderr).toBe(0);
    const first = await run(["publish", "@test/skills/review", "--json"]);
    expect(first.exitCode, first.stdout + first.stderr).toBe(0);
    firstPublish = path.join(author.path, "first-publish.json");
    fs.writeFileSync(firstPublish, first.stdout);
  }, 180_000);

  afterAll(async () => {
    for (const fixture of readers) fixture.cleanup();
    author.cleanup();
    await registry.close();
  });

  it("keeps a missing version and an unavailable extension distinct from a present release named twice", async () => {
    const release = publishedRelease(registry, "review");
    const missing = `@test/skills/review@99.0.0`;
    const absent = "@test/skills/absent@1.0.0";
    const sent = journal(registry);
    const result = await reader().run([
      "verify",
      release.id,
      missing,
      absent,
      release.id,
      "--json",
    ]);
    expect(result.exitCode, result.stdout + result.stderr).toBe(1);
    const answer = decode(result.stdout);
    expect(answer.result.releases).toMatchObject([
      {
        id: release.id,
        requestRefs: ["request-1", "request-4"],
        presence: satisfied,
        archive: satisfied,
      },
      {
        id: missing,
        presence: { conclusion: "attention-required", finding: "version-missing" },
        archive: unobservedArchive,
      },
      {
        id: absent,
        presence: { conclusion: "attention-required", finding: "extension-unavailable" },
        archive: unobservedArchive,
      },
    ]);
    expect(answer.result.verdict).toEqual({
      ok: false,
      reasons: [
        { check: "presence", code: "attention-required", refs: [missing, absent] },
        { check: "archive", code: "incomplete-assessment", refs: [missing, absent] },
      ],
    });
    // One selection exchange and one admission exchange; the release named
    // twice is read once.
    const requests = sent();
    expect(requests.purposes).toEqual(["select", "authorize-exact"]);
    expect(requests.archives).toHaveLength(1);
    expect(requests.archives[0]?.path.endsWith(`/review/${release.version}/archive`)).toBe(true);
  });

  it("verifies a saved publish result's admitted set against the expectations it records", async () => {
    const release = publishedRelease(registry, "review");
    // The default Registry is unreachable: only the Registry the result records can answer.
    const fixture = reader("unreachable");
    const recorded = journal(registry);
    const uploaded = await fixture.run(["verify", "--publish-result", firstPublish, "--json"]);
    expect(uploaded.exitCode, uploaded.stdout + uploaded.stderr).toBe(0);
    const reads = recorded();
    expect(reads.purposes).toEqual(["select", "authorize-exact"]);
    expect(reads.archives.map((request) => request.usagePurpose)).toEqual(["verification"]);
    expect(decode(uploaded.stdout)).toMatchObject({
      ok: true,
      result: {
        registry: { endpoint: registry.url, selectedBy: "publish-result" },
        selection: { mode: "publish-result", requests: [{ id: "request-1" }] },
        releases: [
          {
            id: release.id,
            expectation: { integrity: release.integrity, source: "publish-result" },
            reported: { participation: "publish" },
            presence: satisfied,
            identity: satisfied,
            archive: satisfied,
          },
        ],
      },
    });
  });

  it("refuses an inexact selection before any request", async () => {
    const fixture = reader();
    const sent = journal(registry);
    const range = await fixture.run(["verify", "@test/skills/review@^1.0.0", "--json"]);
    expect(range.exitCode, range.stdout + range.stderr).toBe(2);
    expect(Schema.decodeUnknownSync(ErrorAnswer)(JSON.parse(range.stdout)).code).toBe("usage");
    expect(sent().requests).toEqual([]);
  });
});
