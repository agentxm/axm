import * as Effect from "effect/Effect";
import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { resolveAxmCacheRootPure } from "@agentxm/host-primitives";
import type { MixedRelease } from "./mixed-workspace-fixture.js";
import type { MixedFixture, Scenario } from "./mixed-workspace-scenarios.js";
import type { Workspace } from "./mixed-workspace-process.js";
export function copy(from: string, to: string) {
  fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
}
export function emptySample(sample: Workspace) {
  fs.rmSync(path.dirname(sample.workspace), { recursive: true, force: true });
  fs.mkdirSync(sample.workspace, { recursive: true });
  fs.mkdirSync(sample.home, { recursive: true });
}
export const archiveCache = (sample: Workspace) =>
  path.join(
    resolveAxmCacheRootPure(path.join, process.platform, sample.home, { axmUserHome: sample.home }),
    "archives",
  );

/** Seed exact bytes in AXM's content-addressed archive directory; the timed CLI still checks them. */
function warmArchives(
  sample: Workspace,
  registryRoot: string,
  f: MixedFixture,
  size: number,
  release: MixedRelease,
) {
  const folder = archiveCache(sample);
  fs.mkdirSync(folder, { recursive: true });
  for (const { fqn } of f.manifest.packages) {
    const source = path.join(registryRoot, "registry-" + size, "extensions", fqn);
    const versions = f.changedByRelease[release].includes(fqn)
      ? [f.manifest.accepted, f.releaseVersion(release)]
      : [f.manifest.accepted];
    for (const version of versions) {
      const file = path.join(source, version + ".zip");
      const bytes = fs.readFileSync(file);
      const target = path.join(
        folder,
        createHash("sha512").update(bytes).digest("base64url") + ".zip",
      );
      if (!fs.existsSync(target)) fs.writeFileSync(target, bytes);
    }
  }
}

export const resetForTrial = Effect.fnUntraced(function* <E, R>(
  sample: Workspace,
  seed: string,
  registryRoot: string,
  f: MixedFixture,
  size: number,
  s: Scenario,
  prepare: (args: readonly string[]) => Effect.Effect<void, E, R>,
) {
  emptySample(sample);
  if (s.start === "warm-restore" || s.start === "cold-restore") {
    for (const file of ["axm.json", "axm.lock"])
      fs.copyFileSync(path.join(seed, "workspace", file), path.join(sample.workspace, file));
  } else copy(path.join(seed, "workspace"), sample.workspace);
  copy(path.join(seed, "home"), sample.home);
  f.selectRelease("current");
  if (s.start === "disabled" && s.subject) yield* prepare(["disable", s.subject]);
  if (s.start === "missing-projection")
    fs.unlinkSync(
      path.join(sample.workspace, ".claude/skills", path.basename(f.actionTarget.skills)),
    );
  f.selectRelease(s.release ?? "current");
  if (s.start === "cold-restore") fs.rmSync(archiveCache(sample), { force: true, recursive: true });
  else warmArchives(sample, registryRoot, f, size, s.release ?? "current");
});
