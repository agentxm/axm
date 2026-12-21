import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applySync,
  expectResolved,
  makeSyncFixture,
  writeAuthoredRule,
} from "../testing/sync-fixture.js";

const OPEN = "<!-- axm:rules -->";
const CLOSE = "<!-- /axm:rules -->";

describe("Malformed region fences", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const reconciledWorkspace = () => {
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: [],
        instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false },
        rules: { review: "workspace" },
      },
    });
    cleanups.push(workspace.cleanup);
    writeAuthoredRule(workspace.root, "review", "Required guidance.");
    return workspace;
  };

  for (const [problem, malform] of [
    ["unpaired", (content: string) => content.replace(`${CLOSE}\n`, "")],
    ["duplicate", (content: string) => `${content}\n${OPEN}\nCopied guidance.\n${CLOSE}\n`],
    ["nested", (content: string) => content.replace(`${OPEN}\n`, `${OPEN}\n${OPEN}\n${CLOSE}\n`)],
    [
      "interleaved",
      (content: string) =>
        content.replace(
          `${CLOSE}\n`,
          `<!-- axm:knowledge -->\n${CLOSE}\n<!-- /axm:knowledge -->\n`,
        ),
    ],
  ] as const) {
    it.effect(`${problem} fences block reconciliation without changing any bytes`, () => {
      const workspace = reconciledWorkspace();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            const invalid = malform(workspace.readFile("AGENTS.md"));
            workspace.writeFile("AGENTS.md", invalid);
            const before = workspace.snapshot();

            const operationResult = expectResolved(yield* applySync());

            expect(deriveOperationOutcome(operationResult)).toBe("blocked");
            expect(workspace.readFile("AGENTS.md")).toBe(invalid);
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  }

  it.effect("a fence outside the region vocabulary does not block and stays untouched", () => {
    const workspace = reconciledWorkspace();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          const withUnknown = `${workspace.readFile("AGENTS.md")}\n<!-- axm:future -->\nNotes\n<!-- /axm:future -->\n`;
          workspace.writeFile("AGENTS.md", withUnknown);

          const outcome = yield* applySync();

          if (outcome._tag === "Resolved")
            expect(deriveOperationOutcome(outcome.operationResult)).not.toBe("blocked");
          expect(workspace.readFile("AGENTS.md")).toBe(withUnknown);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
