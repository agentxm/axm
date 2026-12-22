import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { makeRecordingFileSystem } from "@agentxm/test-support";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { npmPackageHost } from "../../testing/test-helpers.js";
import { describe, expect, it } from "@effect/vitest";
import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import { PackageContentAdapters, PackageContentError } from "@agentxm/workspace-kernel/sources";
import { memoryPackageAdapter } from "@agentxm/workspace-kernel/sources/testing";
import { writeMinimalPackage } from "../../testing/local-packages.js";
import { DiscoverExtensions, DiscoverOutputSchema } from "../discover-extensions.js";
import { DiscoveryRegistryTest, makeDiscoveryProject } from "../testing.js";

const project = Effect.acquireRelease(Effect.sync(makeDiscoveryProject), (fixture) =>
  Effect.sync(fixture.cleanup),
);
const withProject = <A, E, R>(body: Effect.Effect<A, E, R>) => {
  const registry = DiscoveryRegistryTest();
  return body.pipe(
    Effect.scoped,
    Effect.provide(registry.layer.pipe(Layer.provideMerge(npmPackageHost))),
    Effect.tap(() => Effect.sync(() => expect(registry.requests).toEqual([]))),
  );
};
const claim = (path: string, ref = "@acme/skills/review") => ({
  ref,
  source: { type: "package", path },
});
const skill = "---\nname: review\n---\nRead the guidance.\n";
const decode = Schema.decodeUnknownSync(DiscoverOutputSchema, { onExcessProperty: "error" });

describe("Embedded dependency observations", () => {
  it.effect(
    "finds only direct, shallow Skills before setup and keeps aliases per physical instance",
    () =>
      withProject(
        Effect.gen(function* () {
          const fixture = yield* project;
          fixture.writeJson("app/package.json", {
            dependencies: {
              root: "^1",
              scoped: "npm:@acme/tools@^1",
              mirror: "npm:@acme/tools@^1",
            },
            devDependencies: { dist: "1.0.0" },
            peerDependencies: { agents: "1.0.0" },
            optionalDependencies: { optional: "1.0.0", absent: "1.0.0" },
          });
          for (const [name, entry] of Object.entries({
            root: "SKILL.md",
            scoped: "skills/author/SKILL.md",
            dist: "dist/skills/build/SKILL.md",
            agents: ".agents/skills/run/SKILL.md",
            optional: "skills/opt/SKILL.md",
          })) {
            fixture.writeJson(`node_modules/${name}/package.json`, {
              name: name === "scoped" ? "@acme/tools" : name,
              version: "1.0.0",
            });
            fixture.writeFile(`node_modules/${name}/${entry}`, "Instructions");
          }
          fs.symlinkSync(
            path.join(fixture.root, "node_modules/scoped"),
            path.join(fixture.root, "node_modules/mirror"),
            "junction",
          );
          for (const decoy of [
            "app/SKILL.md",
            "node_modules/transitive/SKILL.md",
            "node_modules/root/examples/demo/SKILL.md",
            "node_modules/root/skills/other/deeper/SKILL.md",
            "node_modules/root/node_modules/nested/SKILL.md",
          ])
            fixture.writeFile(decoy, "Decoy");
          const before = fixture.snapshot();
          const { recording, fileSystem } = makeRecordingFileSystem(yield* FileSystem.FileSystem);
          const query = DiscoverExtensions.query({
            projectDir: path.join(fixture.root, "app"),
            directory: "app",
          }).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));
          const { document } = yield* query;
          expect(decode(document)).toEqual(document);
          expect(document).toMatchObject({
            count: 5,
            totalDetected: 6,
            candidateCount: 5,
            diagnostics: [],
          });
          expect(
            document.items.map((item) => [
              item.package,
              item.keys,
              item.extensions.map((row) => [row.nativeName, row.source]),
            ]),
          ).toEqual([
            [
              "pkg:npm/%40acme/tools@1.0.0",
              ["mirror", "scoped"],
              [["author", { type: "package", path: "skills/author" }]],
            ],
            [
              "pkg:npm/agents@1.0.0",
              ["agents"],
              [["run", { type: "package", path: ".agents/skills/run" }]],
            ],
            [
              "pkg:npm/dist@1.0.0",
              ["dist"],
              [["build", { type: "package", path: "dist/skills/build" }]],
            ],
            [
              "pkg:npm/optional@1.0.0",
              ["optional"],
              [["opt", { type: "package", path: "skills/opt" }]],
            ],
            ["pkg:npm/root@1.0.0", ["root"], [["root", { type: "package", path: "." }]]],
          ]);
          expect(document.items[0]?.extensions[0]?.previews).toEqual(
            ["mirror", "scoped"].map((key) => [
              "axm",
              "skills",
              "install",
              `package:npm/${key}//skills/author`,
              "--preview",
              "--directory",
              "app",
            ]),
          );
          expect(fixture.snapshot()).toEqual(before);
          expect(
            recording.counts(path.join(fixture.root, "node_modules/scoped/skills/author/SKILL.md"))
              .open,
          ).toBe(1);
          const calls = () =>
            recording
              .calls()
              .map((call) => [call.method, call.path].join(" "))
              .sort();
          const first = calls();
          expect(first.some((value) => value.includes("deeper"))).toBe(false);
          recording.reset();
          fixture.writeFile(
            "node_modules/root/skills/other/deeper/extra/depth/SKILL.md",
            "Deep decoy",
          );
          expect((yield* query).document).toEqual(document);
          expect(calls()).toEqual(first);
        }),
      ),
  );

  it.effect("reports malformed dependency sections without dropping valid declarations", () =>
    withProject(
      Effect.gen(function* () {
        const fixture = yield* project;
        fixture.writeJson("package.json", {
          dependencies: { widgets: "npm:widget@^1" },
          devDependencies: ["private"],
          optionalDependencies: null,
        });
        fixture.writeJson("node_modules/widgets/package.json", {
          name: "widget",
          version: "1.0.0",
        });
        fixture.writeFile("node_modules/widgets/SKILL.md", skill);
        const { document } = yield* DiscoverExtensions.query({ projectDir: fixture.root });
        expect(decode(document)).toMatchObject({
          totalDetected: 1,
          candidateCount: 1,
          items: [{ package: "pkg:npm/widget@1.0.0", keys: ["widgets"] }],
          coverage: { local: "incomplete" },
          diagnostics: [
            {
              ecosystem: "npm",
              reason: "invalid",
              recovery: expect.stringContaining("devDependencies"),
            },
          ],
        });
        expect(document.diagnostics[0]?.recovery).toContain("optionalDependencies");
      }),
    ),
  );

  it.effect(
    "keeps two copies of a release independent and rejects unsafe entries without suppressing siblings",
    () =>
      withProject(
        Effect.gen(function* () {
          const fixture = yield* project;
          fixture.writeJson("package.json", {
            dependencies: { one: "npm:widget@*", two: "npm:widget@*" },
          });
          const declared = claim("skills/review");
          fixture.writeJson("node_modules/one/package.json", {
            name: "widget",
            version: "1.0.0",
            agentExtensions: [
              declared,
              claim("../decoy"),
              declared,
              claim("missing"),
              claim("skills/review", "@acme/rules/review"),
              { ...declared, source: { ...declared.source, url: "https://example.invalid" } },
              claim("bad"),
              claim("extras", "@acme/skills/wrong"),
              claim("ambiguous"),
            ],
          });
          fixture.writeJson("node_modules/two/package.json", { name: "widget", version: "1.0.0" });
          fixture.writeFile("node_modules/one/skills/review/SKILL.md", skill);
          fixture.writeFile("node_modules/one/extras/SKILL.md", skill);
          fixture.writeFile("node_modules/one/bad/skill.json", "{");
          fixture.writeFile("node_modules/one/bad/SKILL.md", skill);
          fixture.writeFile("node_modules/one/ambiguous/SKILL.md", skill);
          fixture.writeJson("node_modules/one/ambiguous/skill.json", {
            owner: "@acme",
            name: "review",
            type: "skill",
            version: "1.0.0",
          });
          fixture.writeFile("node_modules/two/skills/review/SKILL.md", skill + "Different bytes");
          fixture.writeFile("node_modules/two/dist/skills/review/SKILL.md", skill);
          fixture.writeFile(
            "node_modules/two/.agents/skills/fallback/SKILL.md",
            "---\nname: ../unsafe\ndescription: $(echo bad)\n---\n",
          );
          fixture.writeFile("node_modules/two/skills/link/asset", "Never read");
          fs.symlinkSync("asset", path.join(fixture.root, "node_modules/two/skills/link/SKILL.md"));
          const before = fixture.snapshot();
          const { document } = yield* DiscoverExtensions.query({ projectDir: fixture.root });
          expect(document.coverage.local).toBe("incomplete");
          expect(document.diagnostics).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ reason: "unsafe", keys: ["two"], path: "skills/link" }),
              expect.objectContaining({ index: 1, reason: "invalid-declaration" }),
              expect.objectContaining({ index: 5, reason: "invalid-declaration" }),
            ]),
          );
          const found = document.items[0]?.extensions ?? [];
          expect(found.filter((entry) => entry.resolved)).toMatchObject([
            {
              ref: declared.ref,
              recommended: true,
              official: false,
              embedded: true,
              declarationIndexes: [0, 2],
              conflicts: ["duplicate-native-name", "multiple-directories"],
            },
          ]);
          const rejected = found.filter((entry) => !entry.resolved);
          expect(rejected).toHaveLength(5);
          for (const entry of rejected)
            expect(entry).toMatchObject({
              reason: expect.any(String),
              resolved: false,
              previews: [],
              recommended: true,
            });
          const other = document.items[1]?.extensions ?? [];
          expect(other.map((entry) => entry.nativeName)).toEqual(["fallback", "review", "review"]);
          expect(
            other.every(
              (entry) => entry.ref === undefined && !entry.recommended && !entry.official,
            ),
          ).toBe(true);
          expect(JSON.stringify(document)).not.toContain("echo bad");
          expect(fixture.snapshot()).toEqual(before);
        }),
      ),
  );

  it.effect(
    "matches seven manifest kinds at an exact directory and verifies the full identity",
    () =>
      withProject(
        Effect.gen(function* () {
          const fixture = yield* project;
          fixture.writeJson("package.json", { dependencies: { widget: "^1" } });
          const recommendations = installableExtensionTypes.map((type) =>
            claim("native", `@acme/${toExtensionTypePlural(type)}/review`),
          );
          fixture.writeJson("node_modules/widget/package.json", {
            name: "widget",
            version: "1.0.0",
            agentExtensions: [...recommendations, claim("native", "@other/skills/review")],
          });
          for (const type of installableExtensionTypes) {
            writeMinimalPackage(path.join(fixture.root, "node_modules/widget/native"), type, {
              name: "review",
            });
          }
          const { document } = yield* DiscoverExtensions.query({ projectDir: fixture.root });
          const entries = document.items[0]?.extensions ?? [];
          expect(entries).toHaveLength(8);
          for (const type of installableExtensionTypes) {
            expect(entries.find((entry) => entry.type === type && entry.resolved)).toMatchObject({
              ref: `@acme/${toExtensionTypePlural(type)}/review`,
              previews: [
                [
                  "axm",
                  toExtensionTypePlural(type),
                  "install",
                  "package:npm/widget//native",
                  "--preview",
                ],
              ],
            });
          }
          expect(entries.filter((entry) => !entry.resolved)).toMatchObject([
            { ref: "@other/skills/review", reason: "identity-mismatch", previews: [] },
          ]);
        }),
      ),
  );

  it.effect(
    "reads the same logical resources once in either adapter, closes handles and isolates interrupted listings",
    () =>
      withProject(
        Effect.gen(function* () {
          const fixture = yield* project;
          const input = {
            type: "npm" as const,
            key: "widgets",
            name: "widget",
            version: "3.2.0",
            agentExtensions: [claim("special/embedded"), claim("skills/review")],
            files: {
              "skills/review/SKILL.md": skill,
              "special/embedded/SKILL.md": skill,
              "skills/maintenance/SKILL.md": "Maintenance",
              "skills/review/examples/deep/SKILL.md": "Deep decoy",
            },
          };
          fixture.writeJson("package.json", { dependencies: { widgets: "npm:widget@*" } });
          fixture.writeJson("node_modules/widgets/package.json", {
            name: input.name,
            version: input.version,
            agentExtensions: input.agentExtensions,
          });
          for (const [file, value] of Object.entries(input.files))
            fixture.writeFile("node_modules/widgets/" + file, value);
          const query = DiscoverExtensions.query({ projectDir: fixture.root });
          const { document } = yield* query;
          fs.rmSync(path.join(fixture.root, "node_modules"), { recursive: true });
          const memory = memoryPackageAdapter(input);
          const observed = yield* query.pipe(
            Effect.provideService(PackageContentAdapters, [memory.adapter]),
          );
          expect(observed.document).toEqual(document);
          yield* Effect.promise(() =>
            expect(
              JSON.stringify({ document, resources: memory.stats }, null, 2) + "\n",
            ).toMatchFileSnapshot("./__snapshots__/embedded.txt"),
          );
          expect(memory.stats).toEqual({
            opened: 1,
            closed: 1,
            listings: ["skills"],
            reads: [
              "skills/maintenance/SKILL.md",
              "skills/review/SKILL.md",
              "special/embedded/SKILL.md",
            ],
          });
          const partial = memoryPackageAdapter({
            ...input,
            resources: (base) => ({
              ...base,
              list: () => Stream.make("maintenance", "review", "review", "../escape"),
              read: (path) =>
                path.startsWith("special/")
                  ? Stream.fail(
                      new PackageContentError({
                        path,
                        reason: "unreadable",
                        detail: "Interrupted read",
                      }),
                    )
                  : base.read(path),
            }),
          });
          const failed = yield* query.pipe(
            Effect.provideService(PackageContentAdapters, [partial.adapter]),
          );
          expect(failed.document.coverage.local).toBe("incomplete");
          expect(failed.document.items[0]?.extensions).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ nativeName: "maintenance", resolved: true }),
              expect.objectContaining({ reason: "unreadable", previews: [] }),
            ]),
          );
          expect(partial.stats.closed).toBe(1);
          expect(
            failed.document.items[0]?.extensions
              .filter((row) => row.resolved)
              .map((row) => row.nativeName),
          ).toEqual(["maintenance"]);
          const metadata = memoryPackageAdapter({ ...input, metadataOnly: true });
          const unavailable = yield* query.pipe(
            Effect.provideService(PackageContentAdapters, [metadata.adapter]),
          );
          expect(unavailable.document.items[0]?.extensions).toHaveLength(2);
          expect(
            unavailable.document.items[0]?.extensions.every(
              (entry) => entry.reason === "unsupported" && entry.previews.length === 0,
            ),
          ).toBe(true);
          expect(unavailable.document.coverage.local).toBe("incomplete");
          expect(metadata.stats.opened).toBe(0);
        }),
      ),
  );
});
