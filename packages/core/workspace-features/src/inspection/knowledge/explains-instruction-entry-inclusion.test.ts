import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { listByType } from "../type-list/type-lists.js";
import { makeKnowledgeInventoryFixture } from "../testing.js";

describe("Knowledge instruction inclusion", () => {
  const rows: ReadonlyArray<{
    readonly label: string;
    readonly enabled: boolean;
    readonly workspaceEntry?: boolean;
    readonly manifestEntry?: boolean;
    readonly instructionFiles: boolean | "undecided";
    readonly knowledgeInstructions: boolean;
    readonly included: boolean;
    readonly reason: string;
  }> = [
    {
      label: "default inclusion",
      enabled: true,
      instructionFiles: true,
      knowledgeInstructions: true,
      included: true,
      reason: "included",
    },
    {
      label: "disabled bundle",
      enabled: false,
      workspaceEntry: true,
      instructionFiles: true,
      knowledgeInstructions: true,
      included: false,
      reason: "bundle-disabled",
    },
    {
      label: "workspace exclusion",
      enabled: true,
      workspaceEntry: false,
      instructionFiles: true,
      knowledgeInstructions: true,
      included: false,
      reason: "workspace-excluded",
    },
    {
      label: "instruction files disabled",
      enabled: true,
      workspaceEntry: true,
      instructionFiles: false,
      knowledgeInstructions: true,
      included: false,
      reason: "instruction-files-disabled",
    },
    {
      label: "instruction files never configured",
      enabled: true,
      workspaceEntry: true,
      instructionFiles: "undecided",
      knowledgeInstructions: true,
      included: false,
      reason: "instruction-files-not-configured",
    },
    {
      label: "Knowledge instruction discovery disabled",
      enabled: true,
      workspaceEntry: true,
      instructionFiles: true,
      knowledgeInstructions: false,
      included: false,
      reason: "knowledge-instructions-disabled",
    },
    {
      label: "manifest exclusion",
      enabled: true,
      manifestEntry: false,
      instructionFiles: true,
      knowledgeInstructions: true,
      included: false,
      reason: "manifest-excluded",
    },
    {
      label: "workspace inclusion overrides manifest exclusion",
      enabled: true,
      workspaceEntry: true,
      manifestEntry: false,
      instructionFiles: true,
      knowledgeInstructions: true,
      included: true,
      reason: "included",
    },
  ];
  for (const row of rows)
    it.effect(row.label, () => {
      const fixture = makeKnowledgeInventoryFixture({
        instructionFiles: row.instructionFiles,
        knowledgeInstructions: row.knowledgeInstructions,
        bundles: [
          {
            name: "platform",
            enabled: row.enabled,
            ...(row.workspaceEntry === undefined ? {} : { instructionEntry: row.workspaceEntry }),
            ...(row.manifestEntry === undefined
              ? {}
              : { manifestInstructionEntry: row.manifestEntry }),
          },
        ],
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            const { items } = yield* listByType({ type: "knowledge" });
            expect(items.find((item) => item.name === "platform")?.instructionEntry).toEqual({
              included: row.included,
              reason: row.reason,
            });
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
