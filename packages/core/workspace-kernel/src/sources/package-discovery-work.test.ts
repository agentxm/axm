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

describe("discovery containment", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-discovery-work-")));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("refuses to follow a linked MCP manifest outside its package", () =>
    Effect.gen(function* () {
      const root = path.join(tempDir, "source");
      const outside = path.join(tempDir, "outside.json");
      write(outside, {
        type: "mcp-server",
        owner: "@acme",
        name: "context",
        version: "1.0.0",
        server: { name: "example.test/context", description: "Context", version: "1.0.0" },
      });
      fs.mkdirSync(root);
      fs.symlinkSync(outside, path.join(root, "mcp.json"));
      const result = yield* discover(root, { ...everything, type: "mcp-server" });
      expect(result).toMatchObject({
        _tag: "Failure",
        failure: {
          category: "validation",
          detail: expect.stringContaining("regular AXM MCP manifest"),
        },
      });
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
