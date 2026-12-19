import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { EXTENSION_TYPE_MATRIX } from "./__generated__/extension-type-matrix.js";
import { runCli } from "./utils.js";
import { selectAuthoredMcpRemote } from "./test-support/protected-state.js";

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog;
 * cli-e2e deliberately has no code dependency on the specifications package.
 */
export const executionBinding = {
  requirements: [
    "cli/uninstall/removes-direct-route-and-recomputes-reachability",
    "cli/activation-follows-desired-state",
    "cli/mcps/projects-to-every-configured-agent",
  ],
  boundary: "process",
  rationale:
    "Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.",
} as const;

const readJson = (filePath: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(filePath, "utf8"));

const writeJson = (filePath: string, value: unknown): void => {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
};

const extensionName = (plural: string): string => `atomic-${plural}`;

const canonicalDirectory = (workspace: string, plural: string): string =>
  path.join(workspace, plural, extensionName(plural));

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const planFrom = (stdout: string): Readonly<Record<string, unknown>> => {
  const document: unknown = JSON.parse(stdout);
  if (!isRecord(document) || !isRecord(document["result"])) {
    throw new Error("Expected a JSON command result with a plan");
  }
  const result = document["result"];
  if (result["contract"] !== "plan-result-v4") {
    throw new Error("Expected a plan-result-v4 command result");
  }
  const units = result["units"];
  if (!Array.isArray(units)) {
    throw new Error("Expected a JSON command result with operation units");
  }
  const counts = result["counts"];
  return {
    total: isRecord(counts) ? counts["total"] : undefined,
    labels: units.map((unit) => (isRecord(unit) ? unit["label"] : undefined)),
  };
};

const planAgentOutputStatuses = (
  stdout: string,
): ReadonlyArray<Readonly<Record<string, unknown>>> => {
  const document: unknown = JSON.parse(stdout);
  if (!isRecord(document) || !isRecord(document["result"])) return [];
  const units = document["result"]["units"];
  if (!Array.isArray(units)) return [];
  const artifactOutcomes = (
    artifact: unknown,
  ): ReadonlyArray<Readonly<Record<string, unknown>>> => {
    if (!isRecord(artifact)) return [];
    const own = Array.isArray(artifact["agentOutputStatuses"])
      ? artifact["agentOutputStatuses"].filter(isRecord)
      : [];
    const members = Array.isArray(artifact["members"])
      ? artifact["members"].flatMap((member) =>
          isRecord(member) ? artifactOutcomes(member["artifact"]) : [],
        )
      : [];
    return [...own, ...members];
  };
  const outcomes = units.flatMap((unit) =>
    isRecord(unit)
      ? [
          ...(Array.isArray(unit["agentOutputStatuses"])
            ? unit["agentOutputStatuses"].filter(isRecord)
            : []),
          ...artifactOutcomes(unit["artifact"]),
        ]
      : [],
  );
  const identities = new Map<string, Readonly<Record<string, unknown>>>();
  for (const outcome of outcomes) {
    const identity = JSON.stringify([
      outcome["extensionType"],
      outcome["name"],
      outcome["agentId"],
    ]);
    const previous = identities.get(identity);
    if (previous !== undefined)
      expect(outcome, `repeated outcome for ${identity}`).toEqual(previous);
    else identities.set(identity, outcome);
  }
  return [...identities.values()];
};

const outcomeIdentities = (outcomes: ReadonlyArray<Readonly<Record<string, unknown>>>) =>
  outcomes.map(({ extensionType, name, agentId }) => ({ extensionType, name, agentId }));

const inspectedItem = (
  stdout: string,
  name: string,
): Readonly<Record<string, unknown>> | undefined => {
  const document: unknown = JSON.parse(stdout);
  if (!isRecord(document) || !isRecord(document["result"])) return undefined;
  const items = document["result"]["items"];
  if (!Array.isArray(items)) return undefined;
  const item = items.find(
    (candidate) =>
      isRecord(candidate) &&
      isRecord(candidate["identity"]) &&
      candidate["identity"]["name"] === name,
  );
  return isRecord(item) ? item : undefined;
};

const expectInspectionOutcome = async (
  workspace: string,
  plural: string,
  name: string,
  expected: "current" | "not-applicable",
): Promise<void> => {
  const listed = await runCli([plural, "show", name, "--json"], { cwd: workspace });
  expect(listed.exitCode, listed.stdout + listed.stderr).toBe(0);
  const item = inspectedItem(listed.stdout, name);
  if (plural === "packs") {
    expect(item).toMatchObject({
      identity: { type: "pack" },
      nativeCoverage: { state: "not-applicable" },
    });
    return;
  }
  expect(item).toMatchObject({
    identity: { type: EXTENSION_TYPE_MATRIX.find((type) => type.plural === plural)?.type, name },
  });
  const outcomes = item?.["agentOutputStatuses"];
  expect(
    Array.isArray(outcomes)
      ? outcomes.find((outcome) => isRecord(outcome) && outcome["agentId"] === "claude-code")
      : undefined,
  ).toMatchObject({
    agentId: "claude-code",
    outcome: expected,
    reasonCode: expect.any(String),
    reason: expect.any(String),
  });
};

const runLifecycleMutation = async (
  workspace: string,
  command: ReadonlyArray<string>,
): Promise<void> => {
  const before = snapshotTree(workspace);
  const preview = await runCli([...command, "--preview", "--json", "--non-interactive"], {
    cwd: workspace,
  });
  expect(preview.exitCode, `preview ${command.join(" ")}\n${preview.stdout}${preview.stderr}`).toBe(
    0,
  );
  expect(snapshotTree(workspace), `preview purity for ${command.join(" ")}`).toEqual(before);

  const applied = await runCli([...command, "--json", "--non-interactive"], {
    cwd: workspace,
  });
  expect(applied.exitCode, `apply ${command.join(" ")}\n${applied.stdout}${applied.stderr}`).toBe(
    0,
  );
  expect(planFrom(applied.stdout), `preview/apply plan for ${command.join(" ")}`).toEqual(
    planFrom(preview.stdout),
  );
  const previewOutcomes = planAgentOutputStatuses(preview.stdout);
  const appliedOutcomes = planAgentOutputStatuses(applied.stdout);
  expect(previewOutcomes, `preview outcomes for ${command.join(" ")}`).not.toHaveLength(0);
  expect(appliedOutcomes, `apply outcomes for ${command.join(" ")}`).not.toHaveLength(0);
  expect(outcomeIdentities(appliedOutcomes)).toEqual(outcomeIdentities(previewOutcomes));
  for (const [index, projected] of previewOutcomes.entries()) {
    const current = appliedOutcomes[index];
    expect(current).toBeDefined();
    expect(projected["outcome"]).toMatch(/^(projected|not-applicable|unsupported)$/);
    expect(current?.["outcome"]).toBe(
      projected["outcome"] === "projected" ? "current" : projected["outcome"],
    );
    if (projected["outcome"] === "projected") {
      // A plan describes future work; only the applied readback verifies it.
      expect(projected["reasonCode"]).not.toBe("verified-native-unit");
      const keys = projected["nativeUnits"];
      if (Array.isArray(keys) && keys.length > 0)
        expect(current?.["nativeUnits"]).toEqual(expect.arrayContaining(keys));
      if (projected["extensionType"] === "skill") {
        expect(keys).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              scope: "project",
              address: expect.objectContaining({ kind: "entry", path: expect.any(String) }),
            }),
          ]),
        );
        expect(current?.["nativeUnits"]).toEqual(keys);
      }
    } else {
      expect(current?.["reasonCode"]).toBe(projected["reasonCode"]);
    }
  }
};

const expectCleanWorkspace = async (cwd: string, context: string): Promise<void> => {
  const result = await runCli(["lint"], { cwd });
  expect(result.exitCode, `${context}: axm lint\n${result.stdout}${result.stderr}`).toBe(0);
};

describe("extension activation lifecycle", () => {
  it("keeps every extension type clean through enabled, disabled, and enabled state", async () => {
    const temp = createTempDir();

    try {
      const setup = await runCli(
        ["init", "--scope", "project", "--agent", "claude-code", "--yes", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stdout + setup.stderr).toBe(0);
      const settingsPath = path.join(temp.path, "axm.json");
      writeJson(settingsPath, {
        ...readJson(settingsPath),
        owner: "@test",
        agents: ["claude-code"],
        lint: {
          rules: {
            "workspace/agents-detected-declared": "off",
            "workspace/configured-but-not-installed": "off",
          },
        },
      });

      for (const row of EXTENSION_TYPE_MATRIX) {
        const name = extensionName(row.plural);
        const created = await runCli([row.plural, "new", name, "--non-interactive"], {
          cwd: temp.path,
        });
        expect(created.exitCode, `create ${row.type}\n${created.stdout}${created.stderr}`).toBe(0);
        if (row.type === "mcp-server") selectAuthoredMcpRemote(temp.path, name);
        if (row.type === "hook" || row.type === "mcp-server")
          await runLifecycleMutation(temp.path, [row.plural, "enable", name]);
      }
      await expectCleanWorkspace(temp.path, "initial enabled state");

      for (const row of EXTENSION_TYPE_MATRIX) {
        const name = extensionName(row.plural);
        await runLifecycleMutation(temp.path, [row.plural, "disable", name]);
        expect(
          fs.existsSync(canonicalDirectory(temp.path, row.plural)),
          `${row.type} canonical package retained after disable`,
        ).toBe(true);

        await runLifecycleMutation(temp.path, [row.plural, "enable", name]);
        await expectInspectionOutcome(
          temp.path,
          row.plural,
          name,
          row.agentOutputPolicy === "not-applicable" ? "not-applicable" : "current",
        );
        if (row.workspaceCapability === "instructions") {
          const instructions = fs.readFileSync(path.join(temp.path, "AGENTS.md"), "utf8");
          expect(instructions).toContain("<!-- axm:rules -->");
          expect(instructions).toContain("<!-- axm:knowledge -->");
          expect(fs.readFileSync(path.join(temp.path, "CLAUDE.md"), "utf8")).toBe(instructions);
        }
      }
      await expectCleanWorkspace(temp.path, "disabled and re-enabled state");

      for (const row of EXTENSION_TYPE_MATRIX) {
        await runLifecycleMutation(temp.path, [row.plural, "uninstall", extensionName(row.plural)]);
      }
      await expectCleanWorkspace(temp.path, "uninstalled state");
    } finally {
      temp.cleanup();
    }
  }, 600_000);

  it("keeps MCP activation, native state, and inspection aligned", async () => {
    const temp = createTempDir();
    const agents = ["claude-code", "codex", "cursor", "gemini-cli", "github-copilot-cli"];
    const settingsPath = path.join(temp.path, "axm.json");
    const runJson = (args: ReadonlyArray<string>) =>
      runCli([...args, "--json", "--non-interactive"], { cwd: temp.path });

    try {
      writeJson(settingsPath, {
        owner: "@test",
        agents,
        mcpServers: {
          context: {
            connection: { transport: "streamable-http", url: "https://example.test/mcp" },
            enabled: false,
          },
        },
        lint: {
          rules: {
            "workspace/agents-detected-declared": "off",
            "workspace/configured-but-not-installed": "off",
          },
        },
      });

      const enabled = await runJson(["mcps", "enable", "context"]);
      expect(enabled.exitCode, enabled.stdout + enabled.stderr).toBe(0);
      expect(planAgentOutputStatuses(enabled.stdout)).toHaveLength(agents.length);
      expect(
        planAgentOutputStatuses(enabled.stdout).every(({ outcome }) => outcome === "current"),
      ).toBe(true);

      const disabled = await runJson(["mcps", "disable", "context"]);
      expect(disabled.exitCode, disabled.stdout + disabled.stderr).toBe(0);
      expect(
        planAgentOutputStatuses(disabled.stdout).every(
          ({ outcome }) => outcome === "not-applicable",
        ),
      ).toBe(true);
      const disabledCodex = fs.readFileSync(path.join(temp.path, ".codex/config.toml"), "utf8");
      expect(disabledCodex).toContain("[mcp_servers.context]");
      expect(disabledCodex).toContain("enabled = false");
      for (const relative of [".mcp.json", ".cursor/mcp.json", ".gemini/settings.json"]) {
        const native = readJson(path.join(temp.path, relative));
        expect(JSON.stringify(native), relative).not.toContain('"context"');
      }
      const shownDisabled = await runJson(["mcps", "show", "context"]);
      expect(shownDisabled.exitCode, shownDisabled.stdout + shownDisabled.stderr).toBe(0);
      const outcomes = inspectedItem(shownDisabled.stdout, "context")?.["agentOutputStatuses"];
      expect(outcomes).toHaveLength(agents.length);
      expect(outcomes).toEqual(
        expect.arrayContaining(
          agents.map((agentId) =>
            expect.objectContaining({
              agentId,
              outcome: "current",
              reason: expect.stringContaining(agentId === "codex" ? "is disabled" : "is absent"),
            }),
          ),
        ),
      );
      const synced = await runJson(["sync"]);
      expect(synced.exitCode, synced.stdout + synced.stderr).toBe(0);
      expect(fs.readFileSync(path.join(temp.path, ".codex/config.toml"), "utf8")).toBe(
        disabledCodex,
      );

      const reenabled = await runJson(["mcps", "enable", "context"]);
      expect(reenabled.exitCode, reenabled.stdout + reenabled.stderr).toBe(0);
      expect(fs.readFileSync(path.join(temp.path, ".codex/config.toml"), "utf8")).toContain(
        "enabled = true",
      );
      const listed = await runJson(["mcps", "list"]);
      expect(listed.exitCode, listed.stdout + listed.stderr).toBe(0);
      const inventory: unknown = JSON.parse(listed.stdout);
      expect(inventory).toMatchObject({
        result: {
          items: [
            {
              name: "context",
              localName: "context",
              enabled: true,
              management: "direct",
              source: { kind: "inline" },
              configurationPresent: true,
            },
          ],
        },
      });
    } finally {
      temp.cleanup();
    }
  }, 120_000);
});
