import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { captureHelpDocForArgs } from "../../test-support/command-tree-test-helpers.js";

describe("Pure command groups", () => {
  it.effect.each([
    { group: "token", leaf: "show" },
    { group: "instructions", leaf: "status" },
  ])("$group shows its inspection leaf without runtime services", ({ group, leaf }) =>
    Effect.gen(function* () {
      // This capture provides parser/help services; neither an authenticated
      // runtime nor a workspace layer exists for a group to execute against.
      const doc = yield* captureHelpDocForArgs([group]);
      expect(doc.usage).toContain(`axm ${group}`);
      expect(
        doc.subcommands?.flatMap((section) => section.commands.map((command) => command.name)),
      ).toContain(leaf);
      for (const example of doc.examples ?? []) {
        expect(example.command).not.toBe(`axm ${group}`);
      }
    }),
  );
});
