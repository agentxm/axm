/**
 * Unit tests for git module.
 *
 * Tests git operations for cloning repositories at specific refs.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it, vi } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import { NetworkDisabled, withoutLocalGitEnvironment } from "@agentxm/host-primitives";
import {
  compareDirectoryToHead,
  getRemoteUrl,
  getExactTag,
  readCheckoutRevision,
  listRemoteRefs,
  shallowClone,
  shallowFetchCommit,
} from "./operations.js";
import { GitOperationFailed } from "../errors.js";
import {
  makeOperationLifecycle,
  OperationLifecycle,
  subscribeLossless,
  type OperationEvent,
} from "../../operations/index.js";

describe("git", () => {
  let tempDir: string;

  beforeEach(() => {
    // Create a unique temp directory for each test
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "git-test-"));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    // Clean up temp directory
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  /**
   * Helper to create a local git repository for testing
   */
  const createLocalRepo = async (repoPath: string, objectFormat = "sha1"): Promise<void> => {
    fs.mkdirSync(repoPath, { recursive: true });
    const { execSync } = await import("node:child_process");
    const gitOptions = {
      cwd: repoPath,
      env: withoutLocalGitEnvironment(process.env),
      stdio: "pipe",
    } as const;
    execSync(`git init --object-format=${objectFormat}`, gitOptions);
    execSync("git config user.email 'test@test.com'", gitOptions);
    execSync("git config user.name 'Test'", gitOptions);
    fs.writeFileSync(path.join(repoPath, "README.md"), "# Test Repo");
    execSync("git add .", gitOptions);
    execSync("git commit -m 'Initial commit'", gitOptions);
  };

  it.effect(
    "fetches a pinned commit without changing an inherited linked-worktree repository",
    () =>
      Effect.gen(function* () {
        const sentinel = path.join(tempDir, "sentinel");
        const linked = path.join(tempDir, "linked");
        const source = path.join(tempDir, "source");
        const destination = path.join(tempDir, "destination");
        yield* Effect.promise(() => createLocalRepo(sentinel));
        yield* Effect.promise(() => createLocalRepo(source));
        const environment = withoutLocalGitEnvironment(process.env);
        const git = (cwd: string, ...args: string[]) =>
          execFileSync("git", args, { cwd, env: environment, encoding: "utf8" }).trim();
        git(sentinel, "worktree", "add", "--detach", linked);
        git(sentinel, "remote", "add", "sentinel", source);
        const refs = git(sentinel, "show-ref");
        const remotes = git(sentinel, "remote", "-v");
        const commit = git(source, "rev-parse", "HEAD");
        fs.mkdirSync(destination);
        vi.stubEnv("GIT_DIR", git(linked, "rev-parse", "--absolute-git-dir"));
        vi.stubEnv("GIT_EXEC_PATH", path.join(tempDir, "caller-helpers"));
        // Capture failure so that caller integrity is checked even when acquisition fails.
        const outcome = yield* shallowFetchCommit(source, destination, commit).pipe(Effect.exit);
        expect(git(sentinel, "config", "--bool", "core.bare")).toBe("false");
        expect(git(sentinel, "show-ref")).toBe(refs);
        expect(git(sentinel, "remote", "-v")).toBe(remotes);
        expect(outcome._tag).toBe("Success");
        expect(git(destination, "rev-parse", "HEAD")).toBe(commit);
        expect(fs.readFileSync(path.join(destination, "README.md"), "utf8")).toBe("# Test Repo");
      }),
  );

  it.effect(
    "passes inherited transport settings and noninteractive overrides without editors or pagers",
    () =>
      Effect.sync(() => {
        const binDir = path.join(tempDir, "bin");
        const resultPath = path.join(tempDir, "observed-env.txt");
        fs.mkdirSync(binDir);
        fs.writeFileSync(
          path.join(binDir, "git"),
          `#!/bin/sh
case "$PATH" in "$AXM_GIT_PROBE_BIN":*) path_state=ok ;; *) path_state=missing ;; esac
if [ "$HTTPS_PROXY" = "proxy-sentinel" ]; then proxy_state=ok; else proxy_state=missing; fi
if [ "$SSH_AUTH_SOCK" = "ssh-sentinel" ]; then ssh_state=ok; else ssh_state=missing; fi
if [ "$GIT_SSH_COMMAND" = "ssh-command-sentinel" ]; then ssh_command_state=ok; else ssh_command_state=missing; fi
if env | grep -iqE '^(editor|visual|git_editor|git_sequence_editor|pager|git_pager)='; then interactive_state=present; else interactive_state=ok; fi
if [ "$GIT_TERMINAL_PROMPT" = "0" ]; then prompt_state=ok; else prompt_state=missing; fi
if [ "$GIT_LFS_SKIP_SMUDGE" = "1" ]; then lfs_state=ok; else lfs_state=missing; fi
printf '%s\\n' "$path_state" "$proxy_state" "$ssh_state" "$ssh_command_state" "$interactive_state" "$prompt_state" "$lfs_state" > "$AXM_GIT_PROBE_RESULT"
printf '0000000000000000000000000000000000000000\\trefs/heads/main\\n'
`,
          { mode: 0o700 },
        );
        const program = `
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
const { listRemoteRefs } = await import(process.argv[1]);
const refs = await Effect.runPromise(listRemoteRefs("probe").pipe(Effect.provide(NodeServices.layer)));
if (!Object.hasOwn(refs.branches, "main")) process.exitCode = 2;
if (process.env.GIT_EDITOR !== "git-editor-sentinel" || process.env.git_pager !== "pager-alias-sentinel") {
  process.exitCode = 3;
}
`;
        const operationsUrl = new URL(
          "../../../dist/src/sources/git/operations.js",
          import.meta.url,
        ).href;
        execFileSync(process.execPath, ["--input-type=module", "-e", program, operationsUrl], {
          cwd: process.cwd(),
          env: {
            ...withoutLocalGitEnvironment(process.env),
            PATH: `${binDir}${path.delimiter}${process.env["PATH"] ?? ""}`,
            HTTPS_PROXY: "proxy-sentinel",
            SSH_AUTH_SOCK: "ssh-sentinel",
            GIT_SSH_COMMAND: "ssh-command-sentinel",
            PAGER: "pager-sentinel",
            GIT_PAGER: "git-pager-sentinel",
            git_pager: "pager-alias-sentinel",
            EDITOR: "editor-sentinel",
            VISUAL: "visual-sentinel",
            GIT_EDITOR: "git-editor-sentinel",
            Git_Sequence_Editor: "sequence-editor-sentinel",
            GIT_TERMINAL_PROMPT: "1",
            GIT_LFS_SKIP_SMUDGE: "0",
            AXM_GIT_PROBE_BIN: binDir,
            AXM_GIT_PROBE_RESULT: resultPath,
          },
          timeout: 10_000,
          stdio: "pipe",
        });

        expect(fs.readFileSync(resultPath, "utf8").trim().split("\n")).toEqual([
          "ok",
          "ok",
          "ok",
          "ok",
          "ok",
          "ok",
          "ok",
        ]);
      }),
  );

  it.effect("terminates a timed-out Git child and returns a typed failure", () =>
    Effect.sync(() => {
      const binDir = path.join(tempDir, "bin");
      const pidPath = path.join(tempDir, "git-child.pid");
      fs.mkdirSync(binDir);
      fs.writeFileSync(
        path.join(binDir, "git"),
        `#!/bin/sh
printf '%s\\n' "$$" > "$AXM_GIT_PROBE_PID"
exec sleep 30
`,
        { mode: 0o700 },
      );
      const program = `
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
const { listRemoteRefs, withGitOperationBoundary } = await import(process.argv[1]);
const failure = await Effect.runPromise(
  listRemoteRefs("probe").pipe(
    withGitOperationBoundary("list-remote-refs", Duration.seconds(1)),
    Effect.flip,
    Effect.provide(NodeServices.layer),
  ),
);
if (failure.operation !== "list-remote-refs" || !failure.detail.includes("deadline")) {
  process.exitCode = 2;
}
`;
      const operationsUrl = new URL("../../../dist/src/sources/git/operations.js", import.meta.url)
        .href;
      try {
        execFileSync(process.execPath, ["--input-type=module", "-e", program, operationsUrl], {
          cwd: process.cwd(),
          env: {
            ...withoutLocalGitEnvironment(process.env),
            PATH: `${binDir}${path.delimiter}${process.env["PATH"] ?? ""}`,
            AXM_GIT_PROBE_PID: pidPath,
          },
          timeout: 10_000,
          stdio: "pipe",
        });
        const pid = Number(fs.readFileSync(pidPath, "utf8").trim());
        expect(() => process.kill(pid, 0)).toThrow();
      } finally {
        if (fs.existsSync(pidPath)) {
          const pid = Number(fs.readFileSync(pidPath, "utf8").trim());
          try {
            process.kill(pid);
          } catch {
            // The expected terminated child has already exited.
          }
        }
      }
    }),
  );

  describe("checkout revision", () => {
    it.effect("returns tree SHA for repository root", () =>
      Effect.gen(function* () {
        const repoPath = path.join(tempDir, "repo");
        yield* Effect.promise(() => createLocalRepo(repoPath));

        const { gitTreeSha: treeSha } = yield* readCheckoutRevision(repoPath, ".");
        expect(treeSha).toBe(
          execFileSync("git", ["rev-parse", "HEAD^{tree}"], {
            cwd: repoPath,
            env: withoutLocalGitEnvironment(process.env),
            encoding: "utf8",
          }).trim(),
        );
      }),
    );

    it.effect("pairs the selected commit with the exact named package directory", () =>
      Effect.gen(function* () {
        const repo = path.join(tempDir, "repo");
        yield* Effect.promise(() => createLocalRepo(repo));
        const name = "package [one]";
        fs.mkdirSync(path.join(repo, name));
        fs.writeFileSync(path.join(repo, name, "manifest"), "one");
        const git = (args: string[]) =>
          execFileSync("git", args, {
            cwd: repo,
            env: withoutLocalGitEnvironment(process.env),
            encoding: "utf8",
          }).trim();
        git(["add", "."]);
        git(["commit", "-m", "Add package"]);
        expect(yield* readCheckoutRevision(repo, name)).toEqual({
          gitCommitSha: git(["rev-parse", "--verify", "HEAD"]),
          gitTreeSha: git(["write-tree", "--prefix=" + name + "/"]),
        });
      }),
    );

    it.effect("refuses a symlink blob as a directory tree", () =>
      Effect.gen(function* () {
        const repoPath = path.join(tempDir, "repo");
        yield* Effect.promise(() => createLocalRepo(repoPath));
        fs.mkdirSync(path.join(repoPath, "payload"));
        fs.writeFileSync(path.join(repoPath, "payload", "SKILL.md"), "# Skill\n");
        fs.symlinkSync("payload", path.join(repoPath, "selected"));
        const gitOptions = {
          cwd: repoPath,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        } as const;
        execFileSync("git", ["add", "."], gitOptions);
        execFileSync("git", ["commit", "-m", "Add selected entry"], gitOptions);
        const failure = yield* readCheckoutRevision(repoPath, "selected").pipe(Effect.flip);
        expect(failure.operation).toBe("get-tree-sha");
        expect(failure.detail).toContain("not a directory tree");
      }),
    );
  });

  describe("immutable commit acquisition", () => {
    it.effect("refuses a tree object supplied as the recorded commit", () =>
      Effect.gen(function* () {
        const source = path.join(tempDir, "source");
        const checkout = path.join(tempDir, "checkout");
        yield* Effect.promise(() => createLocalRepo(source));
        const { gitTreeSha: tree } = yield* readCheckoutRevision(source, ".");
        fs.mkdirSync(checkout);
        const failure = yield* shallowClone(source, checkout, tree).pipe(
          Effect.provide(NodeServices.layer),
          Effect.flip,
        );
        expect(failure._tag).toBe("GitOperationFailed");
        expect(failure.detail).toContain(tree);
        expect(fs.existsSync(path.join(checkout, "README.md"))).toBe(false);
      }),
    );

    it.effect("fetches a recorded sha256 commit after the branch advances", () =>
      Effect.gen(function* () {
        const source = path.join(tempDir, "source");
        const remote = path.join(tempDir, "remote.git");
        const checkout = path.join(tempDir, "checkout");
        yield* Effect.promise(() => createLocalRepo(source, "sha256"));
        const { execSync } = yield* Effect.promise(() => import("node:child_process"));
        const gitOptions = {
          cwd: source,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        } as const;
        const recorded = execSync("git rev-parse HEAD", {
          ...gitOptions,
          encoding: "utf8",
        }).trim();
        fs.writeFileSync(path.join(source, "README.md"), "# Advanced");
        execSync("git add .", gitOptions);
        execSync("git commit -m 'Advance branch'", gitOptions);
        execSync(`git clone --bare "${source}" "${remote}"`, {
          cwd: tempDir,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        });
        fs.mkdirSync(checkout);

        yield* shallowClone(remote, checkout, recorded).pipe(Effect.provide(NodeServices.layer));

        expect((yield* readCheckoutRevision(checkout, ".")).gitCommitSha).toBe(recorded);
        expect(fs.readFileSync(path.join(checkout, "README.md"), "utf8")).toBe("# Test Repo");
      }),
    );

    it.effect("lists advertised branches and tags", () =>
      Effect.gen(function* () {
        const source = path.join(tempDir, "source");
        const remote = path.join(tempDir, "remote.git");
        yield* Effect.promise(() => createLocalRepo(source));
        const { execSync } = yield* Effect.promise(() => import("node:child_process"));
        execSync("git tag v1.0.0", {
          cwd: source,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        });
        execSync("git tag v2.0.0", {
          cwd: source,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        });
        execSync(`git clone --bare "${source}" "${remote}"`, {
          cwd: tempDir,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        });

        const refs = yield* listRemoteRefs(remote).pipe(Effect.provide(NodeServices.layer));

        const commit = execSync("git rev-parse HEAD", { cwd: source, encoding: "utf8" }).trim();
        expect(refs.head).toBe(commit);
        expect(Object.values(refs.branches)).toEqual([commit]);
        expect(refs.tags).toEqual(["v1.0.0", "v2.0.0"]);
      }),
    );
  });

  describe("compareDirectoryToHead", () => {
    it.effect("reports added, modified, and deleted package files relative to HEAD", () =>
      Effect.gen(function* () {
        const repoPath = path.join(tempDir, "repo");
        yield* Effect.promise(() => createLocalRepo(repoPath));
        const packagePath = path.join(repoPath, "packages", "review");
        fs.mkdirSync(path.join(packagePath, "src"), { recursive: true });
        fs.writeFileSync(path.join(packagePath, "skill.json"), "committed manifest\n");
        fs.writeFileSync(path.join(packagePath, "src", "SKILL.md"), "committed body\n");
        fs.writeFileSync(path.join(packagePath, "old.md"), "removed later\n");
        const { execSync } = yield* Effect.promise(() => import("node:child_process"));
        const gitOptions = {
          cwd: repoPath,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        } as const;
        execSync("git add .", gitOptions);
        execSync("git commit -m 'Add package'", gitOptions);

        fs.writeFileSync(path.join(packagePath, "src", "SKILL.md"), "changed body\n");
        fs.writeFileSync(path.join(packagePath, "notes.md"), "untracked notes\n");
        fs.rmSync(path.join(packagePath, "old.md"));

        const comparison = yield* compareDirectoryToHead(repoPath, packagePath, [
          "notes.md",
          "skill.json",
          "src/SKILL.md",
        ]).pipe(Effect.provide(NodeServices.layer));
        // Independent Git blob vectors include the byte-count header and NUL.
        expect(comparison.differences.find(({ path }) => path === "notes.md")?.workingObject).toBe(
          "401ecdef02c57ddf68be73a902b6585946344d01",
        );
        expect(
          comparison.differences.find(({ path }) => path === "src/SKILL.md")?.workingObject,
        ).toBe("8cb6d19e0285efca51a4e6ea0b576dc5c3dc0c56");

        expect(comparison.repositoryDirectory).toBe("packages/review");
        expect(comparison.headRevision).toMatch(/^[a-f0-9]{40}$/);
        expect(comparison.differences.map(({ path, change }) => ({ path, change }))).toEqual([
          { path: "notes.md", change: "added" },
          { path: "old.md", change: "deleted" },
          { path: "src/SKILL.md", change: "modified" },
        ]);
      }),
    );

    it.effect(
      "compares link bytes, cycles, executable modes, and empty directories truthfully",
      () =>
        Effect.gen(function* () {
          const repoPath = path.join(tempDir, "repo");
          yield* Effect.promise(() => createLocalRepo(repoPath));
          fs.symlinkSync("README.md", path.join(repoPath, "readme"));
          fs.symlinkSync("b", path.join(repoPath, "a"));
          fs.symlinkSync("a", path.join(repoPath, "b"));
          const options = {
            cwd: repoPath,
            env: withoutLocalGitEnvironment(process.env),
            stdio: "pipe",
          } as const;
          execFileSync("git", ["add", "."], options);
          execFileSync("git", ["commit", "-m", "Add links"], options);
          const paths = ["README.md", "readme", "a", "b"];
          const unchanged = yield* compareDirectoryToHead(repoPath, repoPath, paths).pipe(
            Effect.provide(NodeServices.layer),
          );
          expect(unchanged.differences).toEqual([]);
          fs.chmodSync(path.join(repoPath, "README.md"), 0o755);
          fs.unlinkSync(path.join(repoPath, "readme"));
          fs.symlinkSync("./README.md", path.join(repoPath, "readme"));
          fs.mkdirSync(path.join(repoPath, "empty"));
          const changed = yield* compareDirectoryToHead(repoPath, repoPath, [
            ...paths,
            "empty/",
          ]).pipe(Effect.provide(NodeServices.layer));
          expect(changed.differences.map(({ path, change }) => ({ path, change }))).toEqual(
            [
              { path: "empty/", change: "added" },
              { path: "README.md", change: "modified" },
              { path: "readme", change: "modified" },
            ].sort((a, b) => a.path.localeCompare(b.path)),
          );
          expect(
            changed.differences.find(({ path }) => path === "empty/")?.workingObject,
          ).toBeUndefined();
        }),
    );

    it.effect("treats every current file as added when the worktree has no HEAD", () =>
      Effect.gen(function* () {
        const repoPath = path.join(tempDir, "repo");
        fs.mkdirSync(repoPath, { recursive: true });
        const { execSync } = yield* Effect.promise(() => import("node:child_process"));
        execSync("git init", {
          cwd: repoPath,
          env: withoutLocalGitEnvironment(process.env),
          stdio: "pipe",
        });
        fs.writeFileSync(path.join(repoPath, "skill.json"), "uncommitted\n");

        const comparison = yield* compareDirectoryToHead(repoPath, repoPath, ["skill.json"]).pipe(
          Effect.provide(NodeServices.layer),
        );

        expect(comparison.headRevision).toBeUndefined();
        expect(comparison.differences).toEqual([{ path: "skill.json", change: "added" }]);
      }),
    );
  });

  it.effect("rejects inherited configuration overrides despite forwarding the environment", () =>
    Effect.gen(function* () {
      const repoPath = path.join(tempDir, "repo");
      yield* Effect.promise(() => createLocalRepo(repoPath));
      vi.stubEnv("GIT_CONFIG_COUNT", "1");
      vi.stubEnv("GIT_CONFIG_KEY_0", "include.path");
      vi.stubEnv("GIT_CONFIG_VALUE_0", path.join(tempDir, "untrusted-config"));

      const error = yield* readCheckoutRevision(repoPath, ".").pipe(Effect.flip);

      expect(error).toBeInstanceOf(GitOperationFailed);
      expect(error.detail).toContain("allowUnsafeConfigEnvCount");
    }),
  );

  describe("failure detail", () => {
    it.effect("keeps Git's reason and redacts credentials in the locator and reason", () =>
      Effect.gen(function* () {
        const binDir = path.join(tempDir, "bin");
        fs.mkdirSync(binDir);
        fs.writeFileSync(
          path.join(binDir, "git"),
          `#!/bin/sh
printf "fatal: unable to access 'https://robot:s3cret-sentinel@example.invalid/repo.git/': Could not resolve host: example.invalid\\n" >&2
exit 128
`,
          { mode: 0o700 },
        );
        vi.stubEnv("PATH", `${binDir}${path.delimiter}${process.env["PATH"] ?? ""}`);

        const lifecycle = yield* makeOperationLifecycle({ name: "Update", mode: "preview" });
        const events: Array<OperationEvent> = [];
        yield* subscribeLossless(lifecycle, (event) => Effect.sync(() => void events.push(event)));
        const failure = yield* listRemoteRefs(
          "https://robot:s3cret-sentinel@example.invalid/repo.git",
        ).pipe(
          Effect.provideService(OperationLifecycle, lifecycle),
          Effect.provide(NodeServices.layer),
          Effect.flip,
        );
        yield* lifecycle.settle("failed");
        yield* lifecycle.drained.await;
        expect(events).toMatchObject([
          { _tag: "UnitStarted", label: "Git references" },
          { _tag: "UnitResolved", label: "Git references", state: "failed" },
          { _tag: "OperationSettled", outcome: "failed" },
        ]);
        expect(JSON.stringify(events)).not.toMatch(/s3cret-sentinel|example.invalid/u);

        expect(failure.detail).toContain(
          "Failed to list remote Git refs from https://robot:[REDACTED]@example.invalid/repo.git: fatal: unable to access",
        );
        expect(failure.detail).toContain("Could not resolve host: example.invalid");
        expect(failure.detail).not.toContain("s3cret-sentinel");
        expect(failure.cause).toBeDefined();
      }),
    );
  });
});

it.effect("offline refuses every Git execution boundary before inspecting repositories", () =>
  Effect.gen(function* () {
    const directory = "/nonexistent/offline-git-fixture";
    const url = "https://example.invalid/offline-fixture.git";
    const operations = [
      shallowClone(url, directory).pipe(Effect.asVoid),
      shallowFetchCommit(url, directory, "a".repeat(40)).pipe(Effect.asVoid),
      listRemoteRefs(url).pipe(Effect.asVoid),
      getRemoteUrl(directory, "origin").pipe(Effect.asVoid),
      getExactTag(directory).pipe(Effect.asVoid),
      readCheckoutRevision(directory, ".").pipe(Effect.asVoid),
      compareDirectoryToHead(directory, directory, []).pipe(Effect.asVoid),
    ];
    for (const operation of operations) {
      const result = yield* Effect.result(operation);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result))
        expect(result.failure).toMatchObject({
          detail: expect.stringContaining("network-required"),
        });
    }
  }).pipe(Effect.provideService(NetworkDisabled, true), Effect.provide(NodeServices.layer)),
);
