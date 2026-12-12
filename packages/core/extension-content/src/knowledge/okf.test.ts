import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import {
  collectKnowledgeBundleEntries,
  inspectKnowledgeBundle,
  inspectKnowledgeEntries,
  resolveKnowledgeLink,
  type KnowledgeInspection,
} from "./index.js";
import { expectTypeOf } from "vitest";

const conceptById = (concepts: KnowledgeInspection["concepts"], id: string) =>
  concepts.find((concept) => concept.id === id);

layer(NodeServices.layer, { excludeTestServices: true })("Open Knowledge Format bundles", (it) => {
  it.effect("preserves the supplied reader’s file service and failures", () =>
    Effect.gen(function* () {
      const read = (file: string) =>
        Effect.flatMap(FileSystem.FileSystem, (fs) => fs.readFileString(file));
      const inspection = inspectKnowledgeEntries([], read);
      expectTypeOf(inspection).toEqualTypeOf<
        Effect.Effect<KnowledgeInspection, PlatformError.PlatformError, FileSystem.FileSystem>
      >();
      expect((yield* inspection).concepts).toHaveLength(0);
    }),
  );
  it.effect("inventories links without traversing their targets or reading link text", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.makeDirectory(path.join(root, "nested"));
      yield* fs.writeFileString(path.join(root, "nested", "guide.md"), "# Guide\n");
      yield* fs.symlink("nested", path.join(root, "directory-link"));
      yield* fs.symlink("absent.md", path.join(root, "dangling-link"));
      const entries = yield* collectKnowledgeBundleEntries(root).pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          readLink: (target) =>
            Effect.fail(
              PlatformError.systemError({
                _tag: "PermissionDenied",
                module: "FileSystem",
                method: "readLink",
                pathOrDescriptor: target,
              }),
            ),
        }),
      );
      expect(entries).toEqual([
        { relativePath: "dangling-link", type: "SymbolicLink", size: 0n },
        { relativePath: "directory-link", type: "SymbolicLink", size: 0n },
        { relativePath: "nested/guide.md", type: "File", size: 8n },
      ]);
    }).pipe(Effect.scoped),
  );

  it.effect("discovers typed concepts and preserves reserved index semantics", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(root, "index.md"),
        '---\nokf_version: "0.2"\n---\n# Payments knowledge\n\n- [Refunds](payments/refunds.md)\n',
      );
      yield* fs.makeDirectory(path.join(root, "payments"), { recursive: true });
      yield* fs.writeFileString(
        path.join(root, "payments", "refunds.md"),
        "---\ntype: policy\ndescription: Refund policy\ntags: [payments, refunds]\n---\n# Refunds\n\nRefund within 30 days.\n",
      );

      const inspected = yield* inspectKnowledgeBundle(root);
      expect(inspected.diagnostics).toEqual([]);
      expect(inspected.concepts.map((concept) => concept.id)).toEqual([
        "index",
        "payments/refunds",
      ]);
      expect(inspected.concepts.map((concept) => concept.kind)).toEqual(["index", "concept"]);
      expect(conceptById(inspected.concepts, "index")?.authoredLinks).toEqual([
        { target: "payments/refunds.md", line: 6, resolvedConceptId: "payments/refunds" },
      ]);
      expect(conceptById(inspected.concepts, "payments/refunds")?.type).toBe("policy");
    }).pipe(Effect.scoped),
  );

  it.effect("rejects cross-platform path collisions from virtual archive entries", () =>
    Effect.gen(function* () {
      const contents = new Map([
        ["index.md", '---\nokf_version: "0.2"\n---\n# Index\n'],
        ["Concept.md", "---\ntype: reference\n---\n# One\n"],
        ["concept.md", "---\ntype: reference\n---\n# Two\n"],
      ]);
      const inspected = yield* inspectKnowledgeEntries(
        [...contents].map(([relativePath, content]) => ({
          relativePath,
          type: "File",
          size: BigInt(content.length),
        })),
        (relativePath) => Effect.succeed(contents.get(relativePath) ?? ""),
      );
      expect(inspected.diagnostics.some(({ code }) => code === "case-collision")).toBe(true);
    }),
  );

  it.effect("accepts the full okf 0.2 profile without error diagnostics", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(root, "index.md"),
        '---\nokf_version: "0.2"\n---\n# Revenue\n\n- [Schema](schema.md)\n- [Revenue by year](revenue.md)\n',
      );
      yield* fs.writeFileString(
        path.join(root, "schema.md"),
        [
          "---",
          "type: reference",
          "description: GA4 export schema",
          "tags: [analytics]",
          "status: stable",
          "stale_after: 2026-09-23",
          "generated: { by: reference_agent/gemini-2.5-pro, at: 2026-06-20T22:53:05Z }",
          "verified:",
          "  - { by: human:ahormati, at: 2026-06-25T09:00:00Z }",
          "  - { by: process:finance-nightly, at: 2026-06-26T02:00:00Z }",
          "sources:",
          "  - id: ga4-schema",
          "    resource: https://developers.google.com/analytics/bigquery/export-schema",
          "    title: GA4 BigQuery Export schema",
          "    author: team:ga4-docs",
          "    usage_count: 5000",
          "    last_modified: 2026-05-30",
          "usage_window: { from: 2026-06-01, to: 2026-06-30 }",
          "---",
          "# Schema",
          "",
          "Events are sharded daily as `events_YYYYMMDD`.[^ga4-schema]",
          "",
          "[^ga4-schema]: GA4 BigQuery Export schema",
          "",
        ].join("\n"),
      );
      yield* fs.writeFileString(
        path.join(root, "revenue.md"),
        [
          "---",
          "type: Attested Computation",
          "description: Recognized revenue by fiscal year",
          "tags: [finance]",
          "runtime: bigquery",
          "parameters:",
          "  - { name: year, type: integer, required: true }",
          "executor:",
          "  resource: references/skills/run-on-bq.md",
          "  receipt: [job_id, executed_sql, result]",
          "attester:",
          "  resource: references/attesters/revenue.py",
          "---",
          "# Revenue by year",
          "",
          "# Computation",
          "",
          "    SELECT SUM(amount) AS revenue FROM finance.recognized_revenue",
          "",
        ].join("\n"),
      );

      const inspected = yield* inspectKnowledgeBundle(root);
      expect(inspected.okfVersion).toBe("0.2");
      expect(inspected.diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
      const schema = conceptById(inspected.concepts, "schema");
      expect(schema?.trust).toBe("human-reviewed");
    }).pipe(Effect.scoped),
  );

  it.effect("accepts OKF provenance resource forms and diagnoses unsafe paths", () =>
    Effect.gen(function* () {
      const contents = new Map([
        ["index.md", '---\nokf_version: "0.2"\n---\n# Resources\n\n- [Guide](guides/guide.md)\n'],
        [
          "guides/guide.md",
          [
            "---",
            "type: reference",
            "description: Resource forms",
            "tags: [resources]",
            "sources:",
            '  - { resource: "https://example.com/source" }',
            '  - { resource: "urn:isbn:9780143127741" }',
            '  - { resource: "/assets/root.txt" }',
            '  - { resource: "./same.txt" }',
            '  - { resource: "../shared/parent.txt" }',
            '  - { resource: "notes.txt" }',
            '  - { resource: "all queries in analytics project X" }',
            '  - { resource: "./missing.txt" }',
            '  - { resource: "../../outside.txt" }',
            '  - { resource: "" }',
            '  - { resource: "JaVaScRiPt:alert(1)" }',
            '  - { resource: "https://[" }',
            "---",
            "# Guide",
            "",
          ].join("\n"),
        ],
        ["assets/root.txt", "root"],
        ["guides/same.txt", "same"],
        ["shared/parent.txt", "parent"],
        ["guides/notes.txt", "notes"],
      ]);
      const inspected = yield* inspectKnowledgeEntries(
        [...contents].map(([relativePath, content]) => ({
          relativePath,
          type: "File",
          size: BigInt(content.length),
        })),
        (relativePath) => Effect.succeed(contents.get(relativePath) ?? ""),
      );

      const resourceDiagnostics = inspected.diagnostics.filter(({ code }) =>
        ["invalid-sources", "escaping-resource", "unresolved-resource"].includes(code),
      );
      expect(resourceDiagnostics.map(({ code, severity }) => ({ code, severity }))).toEqual([
        { code: "unresolved-resource", severity: "warning" },
        { code: "escaping-resource", severity: "error" },
        { code: "invalid-sources", severity: "error" },
        { code: "invalid-sources", severity: "error" },
        { code: "invalid-sources", severity: "error" },
      ]);
      expect(resourceDiagnostics[0]?.message).toContain("sources[7].resource");
      expect(resourceDiagnostics[1]?.message).toContain("sources[8].resource");
    }),
  );

  it.effect("reports the 0.2 frontmatter families that fail validation", () =>
    Effect.gen(function* () {
      const contents = new Map([
        ["index.md", '---\nokf_version: "0.2"\n---\n# Invalid\n\n- [Broken](broken.md)\n'],
        [
          "broken.md",
          [
            "---",
            "type: reference",
            "description: Broken",
            "tags: [trust]",
            "status: published",
            "stale_after: soon",
            "generated: { by: not a valid actor }",
            "verified:",
            "  - { by: ahormati }",
            "sources:",
            "  - title: Missing resource",
            "---",
            "# Broken",
            "",
          ].join("\n"),
        ],
        [
          "attested.md",
          "---\ntype: Attested Computation\ndescription: Attested\ntags: [finance]\n---\n# Attested\n",
        ],
      ]);
      const inspected = yield* inspectKnowledgeEntries(
        [...contents].map(([relativePath, content]) => ({
          relativePath,
          type: "File",
          size: BigInt(content.length),
        })),
        (relativePath) => Effect.succeed(contents.get(relativePath) ?? ""),
      );
      const errorCodes = new Set(
        inspected.diagnostics
          .filter(({ severity }) => severity === "error")
          .map(({ code }) => code),
      );
      expect(errorCodes.has("invalid-status")).toBe(true);
      expect(errorCodes.has("invalid-stale-after")).toBe(true);
      expect(errorCodes.has("invalid-generated")).toBe(true);
      expect(errorCodes.has("invalid-verified")).toBe(true);
      expect(errorCodes.has("invalid-sources")).toBe(true);
      expect(errorCodes.has("invalid-attestation")).toBe(true);
    }),
  );

  it.effect("rejects an unsupported okf version at the bundle root", () =>
    Effect.gen(function* () {
      const contents = new Map([["index.md", '---\nokf_version: "0.3"\n---\n# Future\n']]);
      const inspected = yield* inspectKnowledgeEntries(
        [...contents].map(([relativePath, content]) => ({
          relativePath,
          type: "File",
          size: BigInt(content.length),
        })),
        (relativePath) => Effect.succeed(contents.get(relativePath) ?? ""),
      );
      const unsupported = inspected.diagnostics.find(
        ({ code }) => code === "unsupported-okf-version",
      );
      expect(unsupported).toBeDefined();
    }),
  );

  const linkBundleFiles = new Set([
    "faq.md",
    "faq/index.md",
    "guides/setup.md",
    "guides/install.md",
    "images/diagram.png",
    "reference/index.md",
  ]);

  it.each([
    [
      "a bundle-absolute path",
      "/reference/index.md",
      { path: "reference/index.md", kind: "markdown" },
    ],
    ["an extensionless path", "install", { path: "guides/install.md", kind: "markdown" }],
    [
      "a directory without a slash",
      "../reference",
      { path: "reference/index.md", kind: "markdown" },
    ],
    [
      "a document before a same-named directory index",
      "../faq",
      { path: "faq.md", kind: "markdown" },
    ],
    ["an asset", "../images/diagram.png", { path: "images/diagram.png", kind: "asset" }],
  ])("resolves %s", (_name, target, expected) => {
    const resolution = resolveKnowledgeLink("guides/setup.md", target, linkBundleFiles);
    expect(resolution).toEqual(
      expected.kind === "markdown"
        ? {
            _tag: "resolved",
            path: expected.path,
            kind: "markdown",
            conceptId: expected.path.replace(/\.md$/, ""),
          }
        : { _tag: "resolved", path: expected.path, kind: "asset" },
    );
  });

  it.each([
    [
      "a query and fragment",
      "install.md?view=raw#steps",
      {
        _tag: "resolved",
        path: "guides/install.md",
        kind: "markdown",
        conceptId: "guides/install",
        query: "view=raw",
        fragment: "steps",
      },
    ],
    ["a missing document", "missing.md", { _tag: "missing", path: "guides/missing.md" }],
    ["malformed percent-encoding", "%E0%A4%A", { _tag: "missing", path: "guides/%E0%A4%A" }],
    ["a relative escape", "../../outside.md", { _tag: "escaped" }],
    ["a bundle-absolute escape", "/../outside.md", { _tag: "escaped" }],
    ["a URL", "https://example.com/guide.md", { _tag: "external" }],
  ])("classifies %s", (_name, target, expected) => {
    expect(resolveKnowledgeLink("guides/setup.md", target, linkBundleFiles)).toEqual(expected);
  });
});
