import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeWorkspaceState } from "./test-support/protected-state.js";
import { readNativeMcpServers } from "./test-support/mcp-package-import-fixture.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/mcps/add/records-and-realizes-inline-configuration",
    "cli/mcps/credentials-remain-host-owned",
    "cli/mcps/selected-distribution-inputs-follow-registry-semantics",
    "cli/mcps/install/local-connection-names-share-source-resolution",
    "cli/show/bounds-path-ownership",
    "cli/check/selection-is-explicit",
  ],
  boundary: "process",
  rationale:
    "Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.",
});

it("selects inline MCP transports and rejects an unsupported working directory even with warning acceptance", async () => {
  const fixture = makeDirectoryFixture();
  try {
    const root = fixture.invoking;
    writeWorkspaceState(root, { owner: "@acme", agents: ["claude-code"] });
    const run = (...args: string[]) =>
      fixture.run(["mcps", ...args, "--json", "--non-interactive", "--quiet"]);
    const stdio = [
      "add",
      "stdio",
      "--transport",
      "stdio",
      "--command",
      "node",
      "--arg=--version",
      "--arg=tail",
      "--env",
      "VIEW=full",
      "--accept-execution-changes",
    ];
    const before = snapshotTree(root);
    const blocked = await run(...stdio, "--cwd", ".", "--accept-warnings");
    expect(blocked.exitCode).toBe(6);
    expect(JSON.parse(blocked.stdout)).toMatchObject({
      ok: false,
      result: {
        blocking: {
          causeCode: "conflict",
          detail: expect.stringContaining("cannot represent an explicit working directory"),
        },
      },
    });
    expect(snapshotTree(root)).toEqual(before);
    const preview = await run(...stdio, "--preview");
    expect(preview.exitCode, preview.stdout).toBe(0);
    expect(snapshotTree(root)).toEqual(before);
    for (const args of [
      stdio,
      [
        "add",
        "http",
        "--url",
        "https://mcp.example.test/http",
        "--transport",
        "streamable-http",
        "--header",
        "X-View=full",
        "--header-env",
        "X-Profile=PROFILE",
      ],
      [
        "add",
        "sse",
        "--url",
        "https://mcp.example.test/sse",
        "--transport",
        "sse",
        "--native-oauth",
        "--accept-warnings",
      ],
      [
        "add",
        "json",
        "--connection",
        '{"transport":"streamable-http","url":"https://mcp.example.test/json"}',
      ],
    ]) {
      const result = await run(...args);
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
    }
    expect(readNativeMcpServers(root)).toMatchObject({
      stdio: { command: "node", args: ["--version", "tail"], env: { VIEW: "full" } },
      http: {
        type: "http",
        url: "https://mcp.example.test/http",
        headers: { "X-View": "full", "X-Profile": "${PROFILE}" },
      },
      sse: { type: "sse", url: "https://mcp.example.test/sse" },
      json: { type: "http", url: "https://mcp.example.test/json" },
    });
    expect(JSON.parse(fs.readFileSync(path.join(root, "axm.json"), "utf8"))).toMatchObject({
      mcpServers: {
        http: { connection: { headers: { "X-Profile": { env: "PROFILE" } } } },
        sse: { auth: { type: "native-oauth" } },
      },
    });
    const query = ["--path", ".mcp.json", "--agent", "claude-code"];
    const show = await run("show", ...query);
    expect(show.exitCode, show.stdout).toBe(0);
    expect(JSON.parse(show.stdout)).toMatchObject({
      result: {
        requests: [{ resolution: "resolved", input: ".mcp.json" }],
        items: expect.arrayContaining(
          ["stdio", "http", "sse", "json"].map((name) =>
            expect.objectContaining({ identity: expect.objectContaining({ name }) }),
          ),
        ),
      },
    });
    const check = await run("check", ...query, "--checks", "ownership", "--strict");
    expect(check.exitCode, check.stdout).toBe(0);
    expect(JSON.parse(check.stdout)).toMatchObject({
      result: {
        strict: true,
        checks: ["ownership"],
        verdict: { ok: true },
        selection: { requests: [{ input: ".mcp.json", resolution: "resolved" }] },
      },
    });
  } finally {
    fixture.cleanup();
  }
}, 120_000);

it("projects an explicit MCP working directory for an agent that supports it", async () => {
  const fixture = makeDirectoryFixture();
  try {
    writeWorkspaceState(fixture.invoking, { owner: "@acme", agents: ["vscode"] });
    const directory = path.join(fixture.invoking, "tools");
    fs.mkdirSync(directory);
    const result = await fixture.run([
      "mcps",
      "add",
      "runner",
      "--command",
      "node",
      "--cwd",
      directory,
      "--arg=--version",
      "--accept-execution-changes",
      "--non-interactive",
      "--json",
    ]);
    expect(result.exitCode, result.stdout + result.stderr).toBe(0);
    expect(
      JSON.parse(fs.readFileSync(path.join(fixture.invoking, ".vscode", "mcp.json"), "utf8")),
    ).toMatchObject({
      servers: { runner: { type: "stdio", command: "node", args: ["--version"], cwd: directory } },
    });
    expect(
      JSON.parse(fs.readFileSync(path.join(fixture.invoking, "axm.json"), "utf8")),
    ).toMatchObject({
      mcpServers: { runner: { connection: { cwd: { base: "absolute", path: directory } } } },
    });
  } finally {
    fixture.cleanup();
  }
}, 120_000);

it("uses distinct packaged MCP distributions and binding authorities for two local names", async () => {
  const fixture = makeDirectoryFixture();
  try {
    const root = fixture.invoking;
    writeWorkspaceState(root, { owner: "@acme", agents: ["claude-code"] });
    const source = path.join(fixture.root, "vendor", "context");
    fs.mkdirSync(source, { recursive: true });
    fs.writeFileSync(
      path.join(source, "mcp.json"),
      JSON.stringify({
        owner: "@acme",
        type: "mcp-server",
        name: "context",
        version: "1.0.0",
        server: {
          name: "ai.acme/context",
          description: "Public fixture",
          version: "1.0.0",
          packages: [
            {
              registryType: "npm",
              identifier: "@acme/context",
              version: "1.0.0",
              transport: { type: "stdio" },
              environmentVariables: [
                { name: "VIEW", isRequired: true },
                { name: "TOKEN", isRequired: true, isSecret: true },
              ],
            },
          ],
          remotes: [{ type: "streamable-http", url: "https://mcp.example.test/remote" }],
        },
      }),
    );
    const install = (alias: string, ...args: string[]) =>
      fixture.run([
        "mcps",
        "install",
        source,
        "--mcp-server",
        "context",
        "--as",
        alias,
        ...args,
        "--accept-execution-changes",
        "--json",
        "--quiet",
        "--non-interactive",
      ]);
    const before = snapshotTree(root);
    const ambiguous = await install("pkg", "--preview");
    expect(ambiguous.exitCode).not.toBe(0);
    expect(snapshotTree(root)).toEqual(before);
    const pkg = /([0-9a-f]{8}) \(package, stdio/u.exec(ambiguous.stdout)?.[1];
    const remote = /([0-9a-f]{8}) \(remote, streamable-http/u.exec(ambiguous.stdout)?.[1];
    if (!pkg || !remote || pkg === remote)
      throw new Error("The CLI must expose both distribution choices");
    const args = [
      "--distribution",
      pkg,
      "--bind",
      "environment/VIEW=detail",
      "--bind-env",
      "environment/TOKEN=FIXTURE_TOKEN",
    ];
    const preview = await install("pkg", ...args, "--preview");
    expect(preview.exitCode, preview.stdout).toBe(0);
    expect(snapshotTree(root)).toEqual(before);
    const applied = await install("pkg", ...args);
    expect(applied.exitCode, applied.stdout).toBe(0);
    const second = await install("remote", "--distribution", remote, "--native-oauth");
    expect(second.exitCode, second.stdout).toBe(0);
    expect(readNativeMcpServers(root)).toMatchObject({
      pkg: {
        command: "npx",
        args: ["-y", "@acme/context@1.0.0"],
        env: { VIEW: "detail", TOKEN: "${FIXTURE_TOKEN}" },
      },
      remote: { type: "http", url: "https://mcp.example.test/remote" },
    });
    const settings = JSON.parse(fs.readFileSync(path.join(root, "axm.json"), "utf8"));
    expect(settings).toMatchObject({
      mcpServers: {
        pkg: {
          source,
          distribution: { kind: "package", identifier: "@acme/context" },
          bindings: [
            { target: { kind: "environment", name: "VIEW" }, value: "detail" },
            { target: { kind: "environment", name: "TOKEN" }, value: { env: "FIXTURE_TOKEN" } },
          ],
        },
        remote: {
          source,
          distribution: { kind: "remote", url: "https://mcp.example.test/remote" },
          auth: { type: "native-oauth" },
        },
      },
    });
    const settled = snapshotTree(root);
    const shown = await fixture.run([
      "mcps",
      "show",
      "remote",
      "--json",
      "--quiet",
      "--non-interactive",
    ]);
    expect(shown.exitCode, shown.stdout).toBe(0);
    expect(JSON.parse(shown.stdout)).toMatchObject({
      result: {
        items: [
          {
            identity: { name: "remote" },
            mcp: {
              authentication: "Host-managed OAuth",
              distributions: expect.arrayContaining([
                expect.objectContaining({ kind: "remote", selected: true }),
              ]),
            },
            agentOutputStatuses: [
              { outcome: "current", manualActions: [expect.stringContaining("select remote")] },
            ],
          },
        ],
      },
    });
    const checked = await fixture.run([
      "sync",
      "--type",
      "mcp-server",
      "--preview",
      "--fail-on-change",
      "--json",
      "--non-interactive",
    ]);
    expect(checked.exitCode, checked.stdout).toBe(0);
    expect(JSON.parse(checked.stdout)).toMatchObject({ outcome: "no-op" });
    expect(snapshotTree(root)).toEqual(settled);
    const changed = await install("third", "--distribution", "ffffffff");
    expect(changed.exitCode).not.toBe(0);
    expect(changed.stdout).toContain("Selected distribution no longer matches");
    expect(snapshotTree(root)).toEqual(settled);
  } finally {
    fixture.cleanup();
  }
}, 120_000);
