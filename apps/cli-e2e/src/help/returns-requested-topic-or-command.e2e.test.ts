import * as fs from "node:fs";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { ErrorEnvelope, HelpTopicDocument } from "../test-support/machine-documents.js";
import { makeDirectoryFixture } from "../test-support/directory-harness.js";

const topicDocument = HelpTopicDocument;

describe("Help target selection", () => {
  it.each([false, true])(
    "returns the requested Markdown topic with machine=%s",
    async (machine) => {
      const fixture = makeDirectoryFixture();
      try {
        const result = await fixture.run([
          "help",
          "package-extensions",
          ...(machine ? ["--json"] : []),
        ]);
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        // This marker-free source includes paragraphs, fenced examples, and a table.
        // Exact text preserves their whitespace without reproducing topic generation.
        const expected = fs.readFileSync(
          new URL("../../../cli/help/topics/package-extensions.md", import.meta.url),
          "utf8",
        );
        if (machine) {
          const document = Schema.decodeUnknownSync(topicDocument)(JSON.parse(result.stdout));
          expect(document.result.topic).toBe("package-extensions");
          expect(document.result.content).toBe(expected);
        } else {
          // The shared process runner strips one final newline; paragraph and
          // fenced-content whitespace must otherwise remain exactly as authored.
          expect(result.stdout).toBe(expected.replace(/\n$/, ""));
        }
      } finally {
        fixture.cleanup();
      }
    },
  );

  it("returns the same nested command help as the command's help flag", async () => {
    const fixture = makeDirectoryFixture();
    try {
      const requested = await fixture.run(["help", "skills", "install", "--json"]);
      const direct = await fixture.run(["skills", "install", "--help", "--json"]);
      expect(requested.exitCode, requested.stdout + requested.stderr).toBe(0);
      expect(direct.exitCode, direct.stdout + direct.stderr).toBe(0);
      expect(JSON.parse(requested.stdout)).toEqual(JSON.parse(direct.stdout));
      expect(JSON.parse(requested.stdout)).toMatchObject({
        type: "help",
        usage: expect.stringContaining("skills install"),
      });
    } finally {
      fixture.cleanup();
    }
  });

  it("offers executable topic discovery for an unknown target", async () => {
    const fixture = makeDirectoryFixture();
    try {
      const result = await fixture.run(["help", "unlisted-help-example", "--json"]);
      expect(result.exitCode).toBe(3);
      const failure = Schema.decodeUnknownSync(ErrorEnvelope)(JSON.parse(result.stdout));
      expect(failure.code).toBe("not_found");
      expect(failure.detail).toContain("unlisted-help-example");
      const recovery = failure.suggestions?.find((entry) => entry.cmd === "axm help");
      expect(recovery).toBeDefined();
      if (recovery?.cmd === undefined) throw new Error("Expected topic-list recovery");
      const listed = await fixture.run([...recovery.cmd.split(" ").slice(1), "--json"]);
      expect(listed.exitCode, listed.stdout + listed.stderr).toBe(0);
      expect(JSON.parse(listed.stdout)).toMatchObject({
        ok: true,
        result: {
          topics: expect.arrayContaining([expect.objectContaining({ name: "basic-usage" })]),
        },
      });
    } finally {
      fixture.cleanup();
    }
  });
});
