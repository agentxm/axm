import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import {
  assertNativeMutationWithin,
  assertNativeMutationWithinRoots,
  assertNoPhysicalOverlap,
  captureNativeDirectoryNames,
  nativeAuthorityRoots,
  resolveNativeEntry,
  resolveNativeReferent,
} from "./index.js";

export const specification = defineSpecification({
  requirement: "workspace/locations/identity-distinguishes-entry-and-referent",
  title: "Physical location identity distinguishes an entry from its referent",
  statement:
    "AXM shall coalesce aliases of one native entry while preserving distinct leaf links, attribute listings to the directory the native filesystem reads, recognize a linked axm.json as a foreign workspace marker only while its target exists, refuse physical escapes and conflicting workspace authorities before mutation, and prohibit overlapping source and output trees.",
  class: "functional",
  role: "supporting",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Real temporary directories and links establish entry identity, containment, and independent workspace boundaries.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("native physical addresses", () => {
  it.effect("keeps Skill routing overrides within declared user authority", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const sandbox = yield* fs
        .makeTempDirectoryScoped()
        .pipe(Effect.flatMap(resolveNativeReferent));
      const home = path.join(sandbox, "home");
      const xdg = path.join(sandbox, "xdg");
      const vendor = path.join(sandbox, "vendor");
      const external = path.join(sandbox, "external");
      const owner = path.join(home, ".axm", "workspace");
      yield* fs.makeDirectory(owner, { recursive: true });
      for (const root of [xdg, vendor, external]) yield* fs.makeDirectory(root);
      const roots = nativeAuthorityRoots(
        path,
        { workspaceRoot: home, scope: "user" },
        {
          skillsDirectoryOverrides: { "claude-code": external },
          xdgConfigRoot: xdg,
          userConfigRootOverrides: { "claude-code": vendor },
        },
      );
      for (const root of [home, xdg, vendor]) {
        const target = path.join(root, "skills", "review");
        expect(
          (yield* assertNativeMutationWithinRoots(roots, target, "entry", owner)).address.kind,
        ).toBe("absent");
      }
      const refused = yield* assertNativeMutationWithinRoots(
        roots,
        path.join(external, "review"),
        "entry",
        owner,
      ).pipe(Effect.flip);
      expect(refused.reason).toBe("escape");
      expect(yield* fs.readDirectory(external)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each(["xdg"] as const)(
    "refuses a declared %s root nested inside another workspace",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const sandbox = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const home = path.join(sandbox, "home");
        const owner = path.join(home, ".axm", "workspace");
        const project = path.join(sandbox, "project");
        const nativeRoot = path.join(project, "nested", "native");
        yield* fs.makeDirectory(owner, { recursive: true });
        yield* fs.makeDirectory(nativeRoot, { recursive: true });
        yield* fs.writeFileString(path.join(project, "axm.json"), "{}");
        const roots = nativeAuthorityRoots(
          path,
          { workspaceRoot: home, scope: "user" },
          {
            skillsDirectoryOverrides: {},
            xdgConfigRoot: nativeRoot,
          },
        );
        const refused = yield* assertNativeMutationWithinRoots(
          roots,
          path.join(nativeRoot, "config.json"),
          "content",
          owner,
        ).pipe(Effect.flip);
        expect(refused.reason).toBe("workspace-conflict");
        expect(yield* fs.readDirectory(nativeRoot)).toEqual([]);
        // An initialized nested project remains authorized for its own output.
        yield* fs.writeFileString(path.join(nativeRoot, "axm.json"), "{}");
        yield* assertNativeMutationWithinRoots(
          [nativeRoot],
          path.join(nativeRoot, "config.json"),
          "content",
          nativeRoot,
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("coalesces different-depth parent aliases but keeps leaf links separate", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const physical = path.join(root, "deep", "native");
      yield* fs.makeDirectory(physical, { recursive: true });
      yield* fs.symlink(physical, path.join(root, "alias"));
      yield* fs.writeFileString(path.join(physical, "config"), "content");
      const direct = yield* resolveNativeEntry(path.join(physical, "config"));
      const alias = yield* resolveNativeEntry(path.join(root, "alias", "config"));
      expect(alias.entryPath).toBe(direct.entryPath);
      const missing = yield* resolveNativeEntry(path.join(root, "alias", "missing", "entry"));
      expect(missing.entryPath).toBe(path.join(physical, "missing", "entry"));
      yield* fs.symlink("deep/native/config", path.join(root, "first"));
      yield* fs.symlink("first", path.join(root, "second"));
      const first = yield* resolveNativeEntry(path.join(root, "first"));
      const second = yield* resolveNativeEntry(path.join(root, "second"));
      expect(first.entryPath).not.toBe(second.entryPath);
      expect(first.referentPath).toBe(second.referentPath);
      expect(second.linkTarget).toBe("first");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("distinguishes a dangling leaf from absence and refuses a dangling ancestor", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      yield* fs.symlink("missing", path.join(root, "dangling"));
      const leaf = yield* resolveNativeEntry(path.join(root, "dangling"));
      expect(leaf.kind).toBe("symlink");
      expect(leaf.referentPath).toBeUndefined();
      const leafReferent = yield* resolveNativeReferent(path.join(root, "dangling")).pipe(
        Effect.result,
      );
      expect(leafReferent._tag).toBe("Failure");
      if (leafReferent._tag === "Failure")
        expect(leafReferent.failure.reason).toBe("dangling-leaf");
      const ancestor = yield* resolveNativeEntry(path.join(root, "dangling", "config")).pipe(
        Effect.result,
      );
      expect(ancestor._tag).toBe("Failure");
      if (ancestor._tag === "Failure") expect(ancestor.failure.reason).toBe("dangling-ancestor");
      yield* fs.symlink("cycle-b", path.join(root, "cycle-a"));
      yield* fs.symlink("cycle-a", path.join(root, "cycle-b"));
      const cycle = yield* resolveNativeEntry(path.join(root, "cycle-a", "config")).pipe(
        Effect.result,
      );
      expect(cycle._tag).toBe("Failure");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("attributes a parent listing to the directory the filesystem actually reads", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const child = path.join(root, "other", "child");
      const link = path.join(root, "link");
      yield* fs.makeDirectory(child, { recursive: true });
      yield* fs.symlink(child, link);
      const viaParent = link + path.sep + "..";
      const native = yield* fs.readDirectory(viaParent);
      const listing = yield* captureNativeDirectoryNames(viaParent, { requireSearch: true });
      expect([...listing.names].sort()).toEqual([...native].sort());
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "preserves a dangling settings link and recognizes its target on the next admission",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const nested = path.join(root, "nested");
        const settings = path.join(nested, "axm.json");
        const target = path.join(root, "settings.json");
        yield* fs.makeDirectory(nested);
        yield* fs.symlink(target, settings);
        const link = yield* fs.readLink(settings);
        const admit = assertNativeMutationWithin(root, path.join(nested, "file"), "content");
        expect((yield* admit).kind).toBe("absent");
        yield* fs.writeFileString(target, "{}");
        expect((yield* admit.pipe(Effect.flip)).reason).toBe("workspace-conflict");
        expect(yield* fs.readLink(settings)).toBe(link);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses escaping content, nested authorities, and overlapping source trees", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const sandbox = yield* fs
        .makeTempDirectoryScoped()
        .pipe(Effect.flatMap(resolveNativeReferent));
      const root = path.join(sandbox, "workspace");
      const child = path.join(root, "child");
      yield* fs.makeDirectory(child, { recursive: true });
      yield* fs.writeFileString(path.join(sandbox, "foreign.json"), "{}");
      yield* fs.symlink(path.join(sandbox, "foreign.json"), path.join(root, "config.json"));
      expect((yield* assertNativeMutationWithin(root, path.join(root, "config.json"))).kind).toBe(
        "symlink",
      );
      const escaped = yield* assertNativeMutationWithin(
        root,
        path.join(root, "config.json"),
        "content",
      ).pipe(Effect.result);
      expect(escaped._tag).toBe("Failure");
      if (escaped._tag === "Failure") expect(escaped.failure.reason).toBe("escape");
      yield* fs.writeFileString(path.join(child, "axm.json"), "{}");
      yield* fs.symlink(path.join(child, "native.json"), path.join(root, "native.json"));
      // An ordinary absent leaf below a foreign authority is refused too.
      const nested = yield* assertNativeMutationWithin(
        root,
        path.join(child, "native.json"),
        "content",
      ).pipe(Effect.result);
      expect(nested._tag).toBe("Failure");
      if (nested._tag === "Failure") expect(nested.failure.reason).toBe("workspace-conflict");
      const source = path.join(root, "source");
      yield* fs.makeDirectory(source);
      for (const output of [source, root, path.join(source, "copy")]) {
        const overlap = yield* assertNoPhysicalOverlap(source, output).pipe(Effect.result);
        expect(overlap._tag).toBe("Failure");
      }
      yield* assertNoPhysicalOverlap(source, path.join(root, "separate"));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses hardlinked content and distinguishes project from user authority", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const home = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const project = path.join(home, "project");
      const userWorkspace = path.join(home, ".axm", "workspace");
      yield* fs.makeDirectory(project);
      yield* fs.makeDirectory(userWorkspace, { recursive: true });
      yield* fs.writeFileString(path.join(project, "axm.json"), "{}");
      yield* fs.writeFileString(path.join(userWorkspace, "axm.json"), "{}");
      const userFile = path.join(home, "native.json");
      yield* fs.writeFileString(userFile, "{}");
      yield* fs.link(userFile, path.join(project, "hardlink.json"));
      const hardlink = yield* assertNativeMutationWithin(
        project,
        path.join(project, "hardlink.json"),
        "content",
      ).pipe(Effect.result);
      expect(hardlink._tag).toBe("Failure");
      if (hardlink._tag === "Failure") expect(hardlink.failure.reason).toBe("hardlink");
      const projectFromUser = yield* assertNativeMutationWithin(
        home,
        path.join(project, "config.json"),
        "content",
        userWorkspace,
      ).pipe(Effect.result);
      expect(projectFromUser._tag).toBe("Failure");
      if (projectFromUser._tag === "Failure")
        expect(projectFromUser.failure.reason).toBe("workspace-conflict");
      const userFromProject = yield* assertNativeMutationWithin(project, userFile, "content").pipe(
        Effect.result,
      );
      expect(userFromProject._tag).toBe("Failure");
      if (userFromProject._tag === "Failure") expect(userFromProject.failure.reason).toBe("escape");
      yield* assertNativeMutationWithin(
        home,
        path.join(userWorkspace, "lock.yaml"),
        "content",
        userWorkspace,
      );
      yield* assertNativeMutationWithin(
        home,
        path.join(home, "user-native.json"),
        "content",
        userWorkspace,
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
