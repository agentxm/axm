/**
 * Discovery containment against physical paths: a portable plugin's MCP
 * configuration may not resolve outside its plugin, while a source reached
 * through a directory alias is still discovered at its lexical paths.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { discoverExtensionPackages, type ExtensionPackageFilter } from "./package-discovery.js";

const write = (file: string, content: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
};

const everything: ExtensionPackageFilter = { names: [], owner: Option.none(), type: "*" };

const discover = (root: string, filter: ExtensionPackageFilter) =>
  discoverExtensionPackages(root, filter).pipe(
    Effect.result,
    Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)),
  );

const writeAgentPlugin = (root: string) => {
  write(path.join(root, "plugin.json"), {
    $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
    name: "reviews",
  });
  write(
    path.join(root, "skills", "review", "SKILL.md"),
    "---\nname: review\ndescription: Review changes\n---\n",
  );
  write(path.join(root, "mcp.json"), {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: { alpha: {} },
  });
};

describe("discovery containment", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-discovery-work-")));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("refuses an MCP configuration that resolves outside its plugin", () =>
    Effect.gen(function* () {
      const plugin = path.join(tempDir, "plugin");
      const outside = path.join(tempDir, "outside.json");
      writeAgentPlugin(plugin);
      fs.renameSync(path.join(plugin, "mcp.json"), outside);
      fs.symlinkSync(outside, path.join(plugin, "mcp.json"));

      const discovered = yield* discover(plugin, { ...everything, type: "mcp-server" });

      expect(discovered._tag).toBe("Failure");
      if (discovered._tag === "Failure") {
        expect(discovered.failure._tag).toBe("SourceNotResolvable");
        expect(discovered.failure.detail).toBe("Plugin MCP configuration escapes its package");
      }
    }),
  );

  it.effect("discovers a marketplace reached through a directory alias at its lexical paths", () =>
    Effect.gen(function* () {
      const target = path.join(tempDir, "target");
      const alias = path.join(tempDir, "alias");
      write(path.join(target, ".claude-plugin", "marketplace.json"), {
        plugins: [{ name: "a", source: "./plugins/a" }],
      });
      write(
        path.join(target, "plugins", "a", "skills", "x", "SKILL.md"),
        "---\nname: x\ndescription: The x skill\n---\n",
      );
      fs.symlinkSync(target, alias, "dir");

      const discovered = yield* discover(alias, { ...everything, type: "skill" });

      expect(discovered._tag).toBe("Success");
      expect(
        (discovered._tag === "Success" ? discovered.success : []).map(
          (candidate) => candidate.directory,
        ),
      ).toStrictEqual([path.join(alias, "plugins", "a", "skills", "x")]);
    }),
  );
});
