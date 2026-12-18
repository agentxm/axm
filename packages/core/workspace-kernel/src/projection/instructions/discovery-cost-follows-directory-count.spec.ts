import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { CanonicalNativePathLive } from "../../locations/live.js";
import { NativePlatformTest } from "../../locations/testing.js";
import { observeInstructionProjection, type InstructionManagedOutputRows } from "../index.js";

export const specification = defineSpecification({
  requirement: "workspace/instructions/discovery-cost-follows-directory-count",
  title: "Instruction discovery reads each directory once and probes only links",
  statement:
    "Instruction discovery shall list each directory it reads once, shall decide from that listing alone which of its entries are files and which are directories, and shall make one further filesystem call only for an entry the listing reports as a link or cannot type.",
  class: "quality",
  characteristic: "performance",
  role: "supporting",
  goals: ["extension-adoption", "platform-reach"],
  boundary: "platform",
  boundaryRationale:
    "Only a real directory tree reports the entry types, directory links and nested working trees whose filesystem calls this obligation counts.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "This evidence observes a host whose listings type every entry and report only real links as links; it does not observe a platform whose listings leave entries untyped or report directories as links, as Windows does for any reparse point.",
      retirementCondition:
        "A supported platform whose directory listings leave entries untyped or report directories as links is covered by its own evidence.",
    },
  ],
});

const NO_ROWS: InstructionManagedOutputRows = new Map();

interface Fixture {
  readonly root: string;
  /** Directories discovery enters and that carry no instruction file. */
  readonly plain: ReadonlyArray<string>;
  /** One ordinary file in each plain directory. */
  readonly files: ReadonlyArray<string>;
  readonly skipped: ReadonlyArray<string>;
  /** An agent configuration directory, read for aliases but never a root. */
  readonly convention: string;
  readonly linked: string;
  readonly nested: string;
  readonly beneathNested: string;
}

/** A workspace of `breadth` directories with `breadth` children each, plus fixed boundaries. */
const workspace = (breadth: number) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
    yield* fs.makeDirectory(path.join(root, ".git"));
    yield* fs.writeFileString(path.join(root, "AGENTS.md"), "# Workspace\n");
    const plain: Array<string> = [];
    for (let outer = 0; outer < breadth; outer += 1) {
      const parent = path.join(root, `area-${outer}`);
      plain.push(parent);
      for (let inner = 0; inner < breadth; inner += 1)
        plain.push(path.join(parent, `part-${inner}`));
    }
    for (const directory of plain) yield* fs.makeDirectory(directory, { recursive: true });
    const files = plain.map((directory) => path.join(directory, "notes.txt"));
    for (const file of files) yield* fs.writeFileString(file, "notes\n");
    const dependencies = path.join(root, "node_modules");
    const dependency = path.join(dependencies, "package");
    yield* fs.makeDirectory(dependency, { recursive: true });
    const skipped = [dependencies, dependency];
    const convention = path.join(root, ".junie");
    yield* fs.makeDirectory(convention);
    yield* fs.writeFileString(path.join(convention, "notes.md"), "notes\n");
    const linked = path.join(root, "linked");
    yield* fs.symlink(path.join(root, "area-0"), linked);
    const nested = path.join(root, "checkout");
    const beneathNested = path.join(nested, "inner");
    yield* fs.makeDirectory(beneathNested, { recursive: true });
    yield* fs.writeFileString(path.join(nested, ".git"), "gitdir: elsewhere\n");
    yield* fs.writeFileString(path.join(beneathNested, "AGENTS.md"), "# Foreign\n");
    return {
      root,
      plain,
      files,
      skipped,
      convention,
      linked,
      nested,
      beneathNested,
    } satisfies Fixture;
  });

const observe = (root: string) =>
  observeInstructionProjection({
    workspaceRoot: root,
    scope: "project",
    configuredAgents: ["claude-code"],
    config: { fileName: "AGENTS.md", gitignoreAliases: false },
    symlinkSupported: true,
    rows: NO_ROWS,
  });

const recorded = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.provide(layerRecordingFileSystem(NodeServices.layer)),
    Effect.scoped,
    Effect.provide(Layer.provideMerge(CanonicalNativePathLive, NativePlatformTest)),
  );

describe("instruction discovery cost", () => {
  it.effect("lists each directory it reads once and reads only a link entry on its own", () =>
    recorded(
      Effect.gen(function* () {
        const recording = yield* FileSystemRecorder;
        const path = yield* Path.Path;
        const ws = yield* workspace(2);
        recording.reset();
        const snapshot = yield* observe(ws.root);
        expect(snapshot.status.roots).toEqual([ws.root]);

        const listings = (directory: string) =>
          recording.calls({ path: directory, method: "readDirectoryEntries" }).length;
        expect(listings(ws.root)).toBe(1);
        for (const directory of ws.plain)
          expect(recording.counts(directory)).toEqual({ readDirectoryEntries: 1 });
        for (const file of ws.files) expect(recording.counts(file)).toEqual({});
        for (const directory of ws.skipped) expect(recording.counts(directory)).toEqual({});
        // An agent configuration directory is listed once, and its entries are not read.
        expect(listings(ws.convention)).toBe(1);
        expect(recording.counts(path.join(ws.convention, "notes.md"))).toEqual({});
        // A directory link costs one lstat, which reports a link, and is never listed.
        expect(recording.counts(ws.linked)).toEqual({ lstat: 1 });
        expect(recording.counts(ws.nested)).toEqual({ readDirectoryEntries: 1 });
        expect(recording.counts(path.join(ws.nested, ".git"))).toEqual({});
        expect(
          recording
            .calls({ method: "readDirectoryEntries" })
            .filter((call) => call.path.startsWith(ws.nested + path.sep)),
        ).toEqual([]);
      }),
    ),
  );

  for (const breadth of [2, 4]) {
    it.effect(`lists as many directories as it reads in a tree of breadth ${breadth}`, () =>
      recorded(
        Effect.gen(function* () {
          const recording = yield* FileSystemRecorder;
          const ws = yield* workspace(breadth);
          recording.reset();
          yield* observe(ws.root);
          const read = [ws.root, ...ws.plain, ws.convention, ws.nested];
          expect(read).toHaveLength(3 + breadth + breadth * breadth);
          expect(
            recording
              .calls({ method: "readDirectoryEntries" })
              .map((call) => call.path)
              .sort(),
          ).toEqual([...read].sort());
        }),
      ),
    );
  }
});
