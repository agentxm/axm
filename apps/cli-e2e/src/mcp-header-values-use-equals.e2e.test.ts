import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeWorkspaceState } from "./test-support/protected-state.js";
import { ErrorEnvelope } from "./test-support/machine-documents.js";

const base = [
  "mcps",
  "add",
  "context",
  "--url",
  "https://mcp.example.test/context",
  "--json",
  "--non-interactive",
];
const decodeError = Schema.decodeUnknownSync(ErrorEnvelope);

describe("MCP header value grammar", () => {
  it("preserves literal separators and symbolic references in preview and apply", async () => {
    const fixture = makeDirectoryFixture();
    try {
      writeWorkspaceState(fixture.invoking, { agents: ["claude-code"] });
      const before = snapshotTree(fixture.invoking);
      const args = [
        ...base,
        "--header",
        "X-Trace=first=second:third",
        "--header-env",
        "Authorization=TOKEN",
      ];
      const preview = await fixture.run([...args, "--preview"]);
      expect(preview.exitCode, preview.stdout + preview.stderr).toBe(0);
      expect(snapshotTree(fixture.invoking)).toEqual(before);
      const applied = await fixture.run(args);
      expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
      const settings: unknown = JSON.parse(
        fs.readFileSync(path.join(fixture.invoking, "axm.json"), "utf8"),
      );
      expect(settings).toMatchObject({
        mcpServers: {
          context: {
            connection: {
              headers: { "X-Trace": "first=second:third", Authorization: { env: "TOKEN" } },
            },
          },
        },
      });
    } finally {
      fixture.cleanup();
    }
  });

  for (const flags of [
    ["--header", "X-Trace:old-value"],
    ["--header", "=value"],
    ["--header", "X-Trace=first", "--header-env", "x-trace=TOKEN"],
  ]) {
    it(`refuses ${JSON.stringify(flags)} without writes`, async () => {
      const fixture = makeDirectoryFixture();
      try {
        writeWorkspaceState(fixture.invoking, { agents: ["claude-code"] });
        const before = snapshotTree(fixture.invoking);
        const failed = await fixture.run([...base, ...flags]);
        expect(failed.exitCode, failed.stdout + failed.stderr).toBe(2);
        const document: unknown = JSON.parse(failed.stdout);
        expect(decodeError(document)).toMatchObject({ ok: false, code: "usage" });
        expect(snapshotTree(fixture.invoking)).toEqual(before);
      } finally {
        fixture.cleanup();
      }
    });
  }
});
