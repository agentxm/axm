import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { afterEach, beforeEach } from "vitest";

import { writeWorkspaceFiles } from "../../test-support/test-stubs.js";
import { makeWorkspaceHandlerTestContext } from "../../test-support/test-helpers.js";
import { handleMcpsAdd } from "./add.js";

describe("mcps add output", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcps-add-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("rejects sensitive environment literals before mutation", () => {
    const { provide } = makeWorkspaceHandlerTestContext({ machine: true });
    writeWorkspaceFiles(path.join(tempDir, ".axm"));
    fs.writeFileSync(
      path.join(tempDir, "axm.json"),
      JSON.stringify({ agents: ["claude-code", "cursor"], mcpServers: {} }),
    );

    return provide(
      Effect.gen(function* () {
        const result = yield* Effect.result(
          handleMcpsAdd({
            connection: Option.none(),
            transport: Option.none(),
            cwd: Option.none(),
            headerEnv: [],
            nativeOauth: false,
            name: "demo",
            command: Option.some("node"),
            arg: ["server.js"],
            url: Option.none(),
            env: ["API_TOKEN=literal-secret"],
            header: [],
            force: false,
            preview: false,
          }),
        );

        expect(Result.isFailure(result)).toBe(true);
        expect(fs.existsSync(path.join(tempDir, ".mcp.json"))).toBe(false);
        const settings = fs.readFileSync(path.join(tempDir, "axm.json"), "utf8");
        expect(settings).not.toContain("literal-secret");
        expect(JSON.parse(settings).mcpServers).toEqual({});
      }),
    );
  });
});
