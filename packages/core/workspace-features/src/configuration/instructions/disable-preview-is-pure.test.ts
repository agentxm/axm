import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { makeConfigurationFixture, type ConfigurationFixture } from "../testing.js";
import { applyInstructionsRequest, previewInstructionsRequest } from "./test-helpers.js";

describe("Instruction management disable preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const fixtureWith = (files: Readonly<Record<string, string>> = {}): ConfigurationFixture => {
    const fixture = makeConfigurationFixture({ settings: { agents: ["claude-code"] }, files });
    cleanups.push(fixture.cleanup);
    return fixture;
  };

  it.effect("a previewed disable of managed instruction files changes no protected state", () => {
    const fixture = fixtureWith({
      "AGENTS.md": "# Authored instructions\n",
      ".gitignore": "dist/\n",
    });
    fs.mkdirSync(path.join(fixture.root, ".git"));
    return fixture
      .provide(
        Effect.gen(function* () {
          yield* applyInstructionsRequest({
            action: "enable",
            fileName: "AGENTS.md",
            gitignoreAliases: true,
          });
          expect(fs.lstatSync(path.join(fixture.root, "CLAUDE.md")).isSymbolicLink()).toBe(true);
          const before = fixture.snapshot();

          const outcome = yield* previewInstructionsRequest({ action: "disable" });

          expect(outcome).toMatchObject({
            outcome: "previewed",
            operationResult: {
              units: [
                expect.objectContaining({
                  state: "ready",
                  artifact: expect.objectContaining({
                    targets: expect.arrayContaining([{ path: "CLAUDE.md", change: "removed" }]),
                  }),
                }),
              ],
            },
          });
          expect(fixture.snapshot()).toEqual(before);
          expect(JSON.parse(fixture.readFile("axm.json"))).toMatchObject({
            instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: true },
          });
          expect(fs.lstatSync(path.join(fixture.root, "CLAUDE.md")).isSymbolicLink()).toBe(true);
          expect(fixture.readFile(".gitignore")).toContain("# axm:instruction-aliases\n");
          expect(fixture.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "a previewed disable of already unmanaged instruction files reports a no-op and changes nothing",
    () => {
      const fixture = fixtureWith();
      const before = fixture.snapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const outcome = yield* previewInstructionsRequest({ action: "disable" });

            expect(outcome).toMatchObject({
              _tag: "Unchanged",
              action: "disable",
              message: "Instruction-file management is already disabled.",
            });
            expect(fixture.snapshot()).toEqual(before);
            expect(fixture.interactionState().confirmApplyChangesCalls).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
