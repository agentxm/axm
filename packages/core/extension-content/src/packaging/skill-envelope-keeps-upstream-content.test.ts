import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { normalizePublishInput } from "../index.js";
import { exactVersion, extensionName, handle } from "../test-helpers.js";
import { buildZip, textContent } from "./test-zip-helpers.js";

const identity = {
  owner: handle("@acme"),
  type: "skill",
  name: extensionName("review"),
  version: exactVersion("1.0.0"),
} as const;
const archiveFor = (body: string | undefined, name = "review") =>
  buildZip([
    { fileName: "skill.json", content: textContent(JSON.stringify({ ...identity, name })) },
    ...(body === undefined ? [] : [{ fileName: "src/SKILL.md", content: textContent(body) }]),
    { fileName: "src/_assets/metadata.json", content: textContent('{"untouched":true}\r\n') },
  ]);

describe("Existing-format skill distribution admission", () => {
  for (const body of [
    "---\r\nname: Upstream Display\r\nallowed-tools: [Read, Bash]\r\nfuture: { enabled: true }\r\n---\r\n# Review\r\n",
    "---\nname: [unfinished\n---\n# Existing body\n",
  ]) {
    it.effect(
      `retains the payload ${body.includes("unfinished") ? "with malformed descriptive metadata" : "with vendor metadata"}`,
      () =>
        Effect.gen(function* () {
          const archiveBytes = archiveFor(body);
          const result = yield* normalizePublishInput({
            declaredIdentity: identity,
            archive: { content: archiveBytes, archiveContentType: "application/zip" },
          });
          expect(result.manifest.identity).toMatchObject(identity);
          expect(result.archive.copyBytes()).toEqual(archiveBytes);
        }),
    );
  }
  it.effect("retains contained links, cycles, executable modes, and empty directories", () =>
    Effect.gen(function* () {
      const archiveBytes = buildZip([
        { fileName: "skill.json", content: textContent(JSON.stringify(identity)) },
        { fileName: "src/SKILL.md", content: textContent("# Existing skill\n") },
        {
          fileName: "src/run.sh",
          content: textContent("#!/bin/sh\n"),
          externalAttributes: 0o100755 << 16,
        },
        { fileName: "src/empty/", content: new Uint8Array(), externalAttributes: 0o40755 << 16 },
        { fileName: "src/run", content: textContent("run.sh"), externalAttributes: 0o120777 << 16 },
        { fileName: "src/a", content: textContent("b"), externalAttributes: 0o120777 << 16 },
        { fileName: "src/b", content: textContent("a"), externalAttributes: 0o120777 << 16 },
      ]);
      const result = yield* normalizePublishInput({
        declaredIdentity: identity,
        archive: { content: archiveBytes, archiveContentType: "application/zip" },
      });
      expect(result.archive.copyBytes()).toEqual(archiveBytes);
    }),
  );

  it.effect("validates AXM-owned envelope fields independently of opaque skill metadata", () =>
    Effect.gen(function* () {
      const archiveBytes = buildZip([
        {
          fileName: "skill.json",
          content: textContent(JSON.stringify({ ...identity, nativeName: "review" })),
        },
        {
          fileName: "src/SKILL.md",
          content: textContent("---\nname: review\nvendor: true\n---\n"),
        },
      ]);
      const failure = yield* normalizePublishInput({
        declaredIdentity: identity,
        archive: { content: archiveBytes, archiveContentType: "application/zip" },
      }).pipe(Effect.flip);
      expect(failure).toMatchObject({ _tag: "ManifestError", code: "manifest_schema_invalid" });
    }),
  );

  it.effect("still refuses missing payloads and an inconsistent envelope identity", () =>
    Effect.gen(function* () {
      for (const archiveBytes of [archiveFor(undefined), archiveFor("# Review\n", "different")]) {
        const failure = yield* normalizePublishInput({
          declaredIdentity: identity,
          archive: { content: archiveBytes, archiveContentType: "application/zip" },
        }).pipe(Effect.flip);
        expect(["FilteredPackageError", "ManifestError"]).toContain(failure._tag);
      }
    }),
  );
});
