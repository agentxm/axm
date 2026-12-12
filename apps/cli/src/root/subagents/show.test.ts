import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { makeWorkspaceHandlerTestContext } from "../../test-support/test-helpers.js";
import { writeWorkspaceFiles } from "../../test-support/test-stubs.js";
import { handleSubagentRender } from "./show.js";

describe("subagents show --render", () => {
  let root: string;
  let previous: string;
  beforeEach(() => {
    previous = process.cwd();
    root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-render-subagent-"));
    process.chdir(root);
    writeWorkspaceFiles(path.join(root, ".axm"), {
      owner: "@acme",
      agents: [],
      subagents: { review: { source: "workspace", enabled: false } },
    });
    fs.mkdirSync(path.join(root, "subagents/review"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "subagents/review/subagent.json"),
      JSON.stringify({
        owner: "@acme",
        type: "subagent",
        name: "review",
        version: "1.0.0",
        description: "Review carefully",
        core: { instructions: "core.md" },
      }),
    );
    fs.writeFileSync(path.join(root, "subagents/review/core.md"), "Review evidence.\n");
  });
  afterEach(() => {
    process.chdir(previous);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it.effect("exits with issues when the selected runtime cannot render the subagent", () => {
    const { provide, rendererState } = makeWorkspaceHandlerTestContext({ machine: true });
    return provide(
      Effect.gen(function* () {
        const outcome = yield* handleSubagentRender({ name: "review", agentId: "windsurf" });
        expect(outcome.exitCode).toBe(1);
        expect(rendererState.results[0]?.result).toMatchObject({
          agentId: "windsurf",
          status: "unsupported",
        });
      }),
    );
  });
});
