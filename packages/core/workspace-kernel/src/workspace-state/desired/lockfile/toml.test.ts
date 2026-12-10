import { describe, expect, it } from "@effect/vitest";
import { Hash } from "node:crypto";
import { vi } from "vitest";
import * as Schema from "effect/Schema";
import { McpSourceKey } from "../../workspace/mcp-source-identity.js";
import {
  LOCKFILE_VERSION,
  LockfileSchema,
  LockfileViewSchema,
  McpServerLockEntrySchema,
  StoredLockfileSchema,
  type Lockfile,
} from "./schema.js";
import { emitLockfileToml } from "./toml.js";
import { parseLockfileToml } from "./toml-values.js";

const tree = (character: string) => `sha256-tree-v2:${character.repeat(64)}`;
const digest = (character: string) => `sha256:${character.repeat(64)}`;

const mcpEntries = [
  {
    source: { type: "registry", url: "https://registry.agentxm.ai" },
    identity: { owner: "@community", name: "sentry" },
    resolved: {
      version: "2.1.0",
      integrity:
        "sha512-9Wts3FBo3Uo/hMSsR5eSGahQBC/zwbkSIRSsOwA2KnHsMD1LOpcDGXWRha+FcjFsUBARcQAxBfStD9PZiJhRjw==",
      publisherBindingId: "hbnd_sentry",
    },
    treeIntegrity: tree("4"),
  },
  {
    source: { type: "git", url: "https://github.com/acme/tools.git", path: "mcps/search" },
    identity: { name: "search" },
    resolved: {
      commit: "238ae8e25d90fefb6a01644334c30cb1f5232efc",
      tree: "13ab38e6293145d89ff12a8478c55b32c408d262",
    },
    treeIntegrity: tree("5"),
  },
].map((entry) => Schema.decodeUnknownSync(McpServerLockEntrySchema)(entry));

/** One of every stored record and binding form. */
const fixture: Lockfile = Schema.decodeUnknownSync(LockfileViewSchema)({
  lockfileVersion: LOCKFILE_VERSION,
  skills: {
    "published-skill": {
      source: { type: "registry", url: "https://registry.agentxm.ai" },
      identity: { owner: "@acme", name: "published-skill" },
      resolved: {
        version: "1.0.0",
        integrity:
          "sha512-O7Eu2jwpjbXeJVl/VNkk8uF+eKJq2JU+2CGO5oLwu76QIeLzAJ0VLJEb8fJexoOpAnFBZnZ6+9jlvQ+wEk7Lig==",
        publisherBindingId: "hbnd_acme",
      },
      treeIntegrity: tree("0"),
    },
    "plugin-review": {
      source: {
        type: "git",
        url: "https://github.com/acme/plugins.git",
        path: "plugins/review/skills/review",
        revision: "v1.0.0",
        distribution: {
          format: "claude",
          packageRoot: "plugins/review",
          componentPath: "skills/review",
          manifestPath: ".claude-plugin/plugin.json",
          marketplace: { path: ".claude-plugin/marketplace.json", name: "acme" },
        },
      },
      identity: { name: "review" },
      resolved: {
        commit: "0123456789abcdef0123456789abcdef01234567",
        tree: "90bd1b48e958257948487b90bee080ba5ed00caa",
      },
      treeIntegrity: tree("1"),
    },
    "local-skill": {
      source: { type: "path", path: "skills/my-skill" },
      identity: { owner: "@acme", name: "local-skill" },
      resolved: { tree: tree("2") },
      treeIntegrity: tree("2"),
    },
    archived: {
      source: {
        type: "http",
        url: "https://example.com/releases/review.tar.gz",
        kind: "archive",
        path: ".",
        portable: true,
      },
      identity: { name: "archived" },
      resolved: {
        format: "tar.gz",
        url: "https://example.com/releases/review.tar.gz",
        digest: digest("a"),
      },
      treeIntegrity: tree("6"),
    },
    indexed: {
      source: {
        type: "http",
        url: "https://example.com/.well-known/agent-skills/index.json",
        kind: "index",
        entry: "indexed",
        path: ".",
        portable: true,
      },
      identity: { name: "indexed" },
      resolved: {
        format: "files",
        files: [
          {
            path: "SKILL.md",
            url: "https://example.com/.well-known/agent-skills/indexed/SKILL.md",
            digest: digest("b"),
          },
          {
            path: "references/guide.md",
            url: "https://example.com/.well-known/agent-skills/indexed/references/guide.md",
            digest: digest("c"),
          },
        ],
      },
      treeIntegrity: tree("7"),
    },
  },
  subagents: {
    researcher: {
      source: { type: "registry", url: "https://registry.agentxm.ai" },
      identity: { owner: "@acme", name: "researcher" },
      resolved: {
        version: "0.3.0",
        integrity:
          "sha512-PikWkvvGjDDmtg897iD/vhH2uZVbxq2K8tn/CB9QHYSt4zgLTYFTGzMVxpMjpJDCyqDplb3fOkrDOOWVAxAZdg==",
        publisherBindingId: "hbnd_acme",
      },
      treeIntegrity: tree("8"),
    },
  },
  packs: {
    docs: {
      source: { type: "registry", url: "https://registry.agentxm.ai" },
      identity: { owner: "@acme", name: "docs" },
      resolved: {
        version: "0.7.0",
        integrity:
          "sha512-iJXdUHP75dmGt0Y5cqwMavC+/vtsV24JulL0BDheDdWOLEmBV+Rt+6x2z122uJN0J1xH44nhG7RO5Ps7LECRsg==",
        publisherBindingId: "hbnd_acme",
      },
      treeIntegrity: tree("9"),
      manifestVersion: "0.7.0",
      manifestContentIdentity: "2250fc5fbce96d2394923209c6bd42da0829f10bb6d15e09ef50de477e196066",
      dependencies: {
        "@acme/skills/docs": "^0.4.0",
        "@acme/knowledge/docs": {
          source: { type: "registry", url: "https://registry.example.com" },
          versionRange: ">=0.11.0",
        },
      },
    },
  },
  projections: {
    rules: {
      contract: 1,
      units: { "AGENTS.md": { gen: digest("a"), output: digest("b") } },
    },
    instructions: {
      contract: 1,
      units: {
        "CLAUDE.md": { gen: digest("b"), output: digest("a") },
        ".gitignore": { output: digest("0") },
      },
    },
  },
});
const view: Lockfile = {
  ...fixture,
  mcpServers: Object.fromEntries(
    mcpEntries.map((entry) => [McpSourceKey.fromLockEntry(entry), entry]),
  ),
};

const tool = parseLockfileToml(`[tool.example]
anything = "preserved verbatim, never read"
nested = { z = [1, 2], a = true }
`).tool;

const encode = Schema.encodeSync(LockfileSchema);
const decode = Schema.decodeUnknownSync(LockfileSchema);
const emit = (lockfile: Lockfile) => emitLockfileToml(encode(lockfile), tool);

describe("canonical lockfile TOML", () => {
  it("keeps mixed binding and MCP component tables attached to their own records", () => {
    const component = (path: string) => ({
      format: "claude",
      root: "plugins/review",
      path,
      manifest: ".claude-plugin/plugin.json",
      marketplace: { path: ".claude-plugin/marketplace.json", name: "acme" },
    });
    const binding = { package: "github.com/acme/toolbox", name: "review", spec: "main" };
    const document = Schema.decodeUnknownSync(StoredLockfileSchema)({
      version: 1,
      skills: {
        zebra: binding,
        alpha: { ...binding, component: component("skills/alpha") },
        beta: binding,
        omega: { ...binding, component: component("skills/omega") },
      },
      mcp: [
        { ...binding, name: "alpha", component: component("mcps/alpha") },
        { ...binding, name: "beta", component: component("mcps/beta") },
      ],
      projections: {
        rules: {
          contract: 1,
          units: { 'docs/"review".md': { gen: digest("a"), output: digest("b") } },
        },
        instructions: { contract: 1, units: { "hook with spaces.json": { output: digest("c") } } },
      },
    });
    const bytes = emitLockfileToml(Schema.encodeSync(StoredLockfileSchema)(document));
    const parsed = parseLockfileToml(bytes).document;
    expect(parsed).toEqual(document);
  });

  it("round-trips the view through bytes", () => {
    const bytes = emit(view);
    expect(decode(parseLockfileToml(bytes).document, { onExcessProperty: "error" })).toEqual(view);
  });

  it("checks each accepted Pack declaration once per wire decode or encode and refuses changed dependencies", () => {
    const checks = vi.spyOn(Hash.prototype, "update");
    const count = () =>
      checks.mock.calls.filter(
        ([input]) => typeof input === "string" && input.includes('"@acme/skills/docs"'),
      ).length;
    try {
      const bytes = emit(view);
      expect(count()).toBe(1);
      expect(decode(parseLockfileToml(bytes).document)).toEqual(view);
      expect(count()).toBe(2);
      const changed = bytes.replace("^0.4.0", "^0.5.0");
      expect(changed).not.toBe(bytes);
      expect(() => decode(parseLockfileToml(changed).document)).toThrow(/manifestContentIdentity/u);
      expect(count()).toBe(3);
    } finally {
      checks.mockRestore();
    }
  });

  it("emits identical bytes for identical content in any insertion order", () => {
    const reordered: Lockfile = {
      ...view,
      skills: Object.fromEntries(Object.entries(view.skills).reverse()),
      mcpServers: Object.fromEntries(Object.entries(view.mcpServers ?? {}).reverse()),
    };
    expect(emit(reordered)).toBe(emit(view));
  });

  it("escapes tool strings and quotes keys that are not bare", () => {
    const toolText = [
      '[tool."my tool"]',
      String.raw`"quote\"and\\slash" = "tab\tline\nfeed\u0001bell\u007f"`,
      "list = []",
      "table = {}",
    ].join("\n");
    const parsed = parseLockfileToml(toolText);
    const bytes = emitLockfileToml({ version: LOCKFILE_VERSION }, parsed.tool);
    expect(parseLockfileToml(bytes).tool).toEqual(parsed.tool);
  });
});
