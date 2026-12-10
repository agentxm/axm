import { mkdtempSync, mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { observeLockDirectoryGrants } from "../benchmarks/workspace-observation-lock-directories.js";
import {
  makeFirstWorkRecorder,
  reconcileFirstWork,
} from "../benchmarks/workspace-observation-first-work.js";

it("a granted lock directory must retain both its own inode and its workspace root through release", () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), "axm-runtime-release-")));
  try {
    const root = join(parent, "workspace"),
      runtime = join(root, ".axm"),
      scratch = join(runtime, "tmp");
    const witness = observeLockDirectoryGrants(root);
    mkdirSync(join(scratch, "workspace-transition.lock"), { recursive: true });
    witness.created("attempt", "runtime", runtime);
    witness.created("attempt", "scratch", scratch);
    const bytes = Buffer.from(JSON.stringify({ pid: process.pid, token: "a".repeat(32) }));
    writeFileSync(witness.holder, bytes);
    expect(witness.removing("attempt", scratch)).toBeUndefined();
    witness.stamped("attempt", witness.holder, bytes);
    expect(witness.removing("attempt", scratch)).toBeUndefined();
    rmSync(join(scratch, "workspace-transition.lock"), { recursive: true });
    expect(witness.removing("attempt", scratch)).toBe("scratch");
    expect(witness.removing("other", scratch)).toBeUndefined();
    expect(witness.removing("attempt", parent)).toBeUndefined();
    renameSync(scratch, scratch + "-old");
    mkdirSync(scratch);
    expect(witness.removing("attempt", scratch)).toBeUndefined();
    expect(witness.removing("attempt", runtime)).toBe("runtime");
    renameSync(root, root + "-old");
    mkdirSync(root);
    renameSync(join(root + "-old", ".axm"), runtime);
    expect(witness.removing("attempt", runtime)).toBeUndefined();
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

it("a second unchanged root stat needs the granted child and parent removals on either side", () => {
  const root = "<workspace>/",
    runtime = root + ".axm",
    scratch = runtime + "/tmp";
  const first = {
    operation: "mkdir",
    targets: [runtime],
    directoryCreation: "a",
    lockTransition: "attempt",
  };
  const second = { ...first, targets: [scratch], directoryCreation: "b" };
  const release = { operation: "rmdir", targets: [scratch], releasedLockDirectory: "b" };
  const finish = { ...release, targets: [runtime], releasedLockDirectory: "a" };
  const cause = "rechecked-the-workspace-root-between-removing-its-two-proven-lock-directories";
  const inner = {
    holder: false,
    port: 1,
    nativeStatus: "success",
    lockTransition: "attempt",
    mutationIndex: 2,
  };
  const outer = { ...inner, mutationIndex: 3 };
  const measure = (
    mutations: Parameters<typeof reconcileFirstWork>[1],
    after = outer,
    target = root,
  ) => {
    const rec = makeFirstWorkRecorder(() => undefined);
    for (const context of [inner, after, after]) rec.metadata("stat", target, "", "same", context);
    return reconcileFirstWork(rec.rows(), mutations);
  };
  const accepted = [first, second, release, finish];
  expect(measure(accepted).causes[cause]).toBe(1);
  expect(measure(accepted).unresolvedCount).toBe(1);
  for (const mutations of [
    [first, second, release],
    [first, second, { ...release, targets: [runtime] }, finish],
    [first, second, release, { ...finish, operation: "rm" }],
    [first, second, release, { ...finish, releasedLockDirectory: "b" }],
    [first, { ...second, lockTransition: "other" }, release, finish],
    [first, second, release, { ...finish, targets: [root + "other"] }],
  ])
    expect(measure(mutations).causes[cause]).toBeUndefined();
  for (const context of [
    { ...outer, port: 2 },
    { ...outer, holder: true },
    { ...outer, lockTransition: "other" },
    { ...outer, mutationIndex: 4 },
  ])
    expect(measure(accepted, context).causes[cause]).toBeUndefined();
  expect(measure(accepted, outer, runtime).causes[cause]).toBeUndefined();
});
