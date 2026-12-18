import * as fs from "node:fs";
import * as path from "node:path";
import { repoRoot } from "@agentxm/test-support/distribution-targets";

// Stage the built public entry outside the checkout, with only the dependencies
// it can use. The separate pack verification checks the tarball contents.
export const stageNpmInstallation = (root: string, binary: string) => {
  const host = `${process.platform}-${process.arch}`;
  const modules = path.join(root, "node_modules");
  const wrapper = path.join(modules, "axm.sh");
  const cli = path.join(repoRoot, "apps", "cli");
  const native = path.join(modules, "@agentxm", `axm-${host}`);
  fs.mkdirSync(native, { recursive: true });
  const manifest = path.join(native, "package.json");
  fs.copyFileSync(path.join(repoRoot, "distribution", host, "package.json"), manifest);
  const installed = path.join(native, process.platform === "win32" ? "axm.exe" : "axm");
  fs.copyFileSync(binary, installed);
  fs.chmodSync(installed, 0o755);
  for (const file of [
    "package.json",
    "dist/src/npm-launcher.js",
    "dist/src/version.js",
    "dist/src/screen/streams.js",
    "dist/src/cli-flags/startup-controls.js",
    "dist/src/cli-flags/resolve-verbosity.js",
  ]) {
    const to = path.join(wrapper, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(cli, file), to);
  }
  for (const dependency of [
    "effect",
    "@agentxm/cli-maintenance",
    "@agentxm/host-primitives",
    "@effect/platform-node",
  ]) {
    fs.mkdirSync(path.dirname(path.join(modules, dependency)), { recursive: true });
    fs.symlinkSync(
      fs.realpathSync(path.join(cli, "node_modules", dependency)),
      path.join(modules, dependency),
      "junction",
    );
  }
  return { entry: path.join(wrapper, "dist", "src", "npm-launcher.js"), manifest, installed };
};
