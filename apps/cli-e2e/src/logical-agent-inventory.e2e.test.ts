import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import * as Schema from "effect/Schema";
import { expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/test-support";
import { runCli } from "./utils.js";
import { publishExtension } from "./test-support/registry-workspace.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/inventories/use-one-item-and-envelope-contract",
    "cli/list/ordinary-inventory-is-local",
  ],
  boundary: "process",
  rationale:
    "A Skill installed from a controlled Registry is visible through overlapping native discovery routes. Root and typed list and show must agree on distinct agents even after the Registry is removed.",
});

const readAgents = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      result: Schema.Struct({
        items: Schema.Array(
          Schema.Struct({
            agents: Schema.Struct({
              configured: Schema.Array(Schema.String),
              observed: Schema.Array(Schema.String),
            }),
          }),
        ),
      }),
    }),
  ),
);

it("reports each observed agent once through every local inventory route", async () => {
  const workspace = createTempDir();
  const registry = createTempDir();
  const registryLocation = pathToFileURL(registry.path).href;
  const owner = "@acme";
  const name = "review";
  const ref = owner + "/skills/" + name;
  const run = async (args: ReadonlyArray<string>) => {
    const output = await runCli([...args, "--json", "--non-interactive"], {
      cwd: workspace.path,
      env: { AXM_NO_UPDATE_CHECK: "1" },
    });
    expect(output.exitCode, output.stdout + output.stderr).toBe(0);
    return output.stdout;
  };
  try {
    try {
      await publishExtension({ registryLocation, owner, plural: "skills", name });
      fs.writeFileSync(
        path.join(workspace.path, "axm.json"),
        JSON.stringify({
          owner,
          agents: ["claude-code"],
          minimumReleaseAge: "0s",
          defaultRegistry: "test",
          sources: [{ name: "test", type: "registry", location: registryLocation }],
        }),
      );
      await run(["install", ref]);
    } finally {
      registry.cleanup();
    }
    const before = snapshotTree(workspace.path);
    const read = async (args: ReadonlyArray<string>) => {
      const { result } = readAgents(await run(args));
      expect(result.items).toHaveLength(1);
      return result.items[0]?.agents;
    };
    const root = await read(["list"]);
    expect(root?.configured).toEqual(["claude-code"]);
    expect(root?.observed).toContain("claude-code");
    expect(root?.observed).toEqual([...new Set(root?.observed)]);
    for (const args of [
      ["skills", "list"],
      ["show", ref],
      ["skills", "show", name],
    ])
      expect(await read(args), args.join(" ")).toEqual(root);
    expect(snapshotTree(workspace.path)).toEqual(before);
  } finally {
    workspace.cleanup();
  }
});
