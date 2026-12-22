import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import {
  decodeExtensionNameSync,
  decodeHandleSync,
} from "@agentxm/extension-model/unstable/extensions";
import { NATIVE_HOOK_BUNDLE_METADATA, prepareNativeHookImport } from "./interchange.js";

describe("native Hook import resources", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const tempDir = (prefix: string) => {
    const dir = nodeFs.realpathSync(nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), prefix)));
    cleanups.push(() => nodeFs.rmSync(dir, { recursive: true, force: true }));
    return dir;
  };

  const importBundle = (source: string) =>
    prepareNativeHookImport({
      source,
      protocol: "claude-code",
      target: {
        owner: decodeHandleSync("@acme"),
        type: "hook",
        name: decodeExtensionNameSync("audit"),
      },
    });

  it.effect("refuses an interpreter option even when quoted and backed by a file", () =>
    Effect.gen(function* () {
      const root = tempDir("hook-import-");
      nodeFs.writeFileSync(nodePath.join(root, "-audit.sh"), "#!/bin/bash\n");
      nodeFs.writeFileSync(
        nodePath.join(root, "hooks.json"),
        JSON.stringify({
          hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "bash '-audit.sh'" }] }] },
        }),
      );
      const failure = yield* importBundle(root).pipe(Effect.flip);
      expect(failure).toMatchObject({ detail: expect.stringContaining("interpreter") });
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect.each([
    {
      file: "data/shared.txt",
      detail: "Hook resource escapes its source package: data/shared.txt.",
    },
    { file: NATIVE_HOOK_BUNDLE_METADATA, detail: "Native metadata escapes its bundle directory." },
  ])("refuses $file outside a symlinked bundle directory", ({ file, detail }) =>
    Effect.gen(function* () {
      const root = tempDir("hook-import-");
      nodeFs.writeFileSync(
        nodePath.join(root, "hooks.json"),
        JSON.stringify({
          hooks: {
            PreToolUse: [
              {
                matcher: "Bash",
                hooks: [{ type: "command", command: "bash src/audit.sh", timeout: 5 }],
              },
            ],
          },
        }),
      );
      nodeFs.mkdirSync(nodePath.join(root, "src"));
      nodeFs.writeFileSync(nodePath.join(root, "src/audit.sh"), "#!/bin/bash\n");
      nodeFs.mkdirSync(nodePath.join(root, "data"));
      nodeFs.writeFileSync(
        nodePath.join(root, NATIVE_HOOK_BUNDLE_METADATA),
        JSON.stringify({
          format: "axm-native-hook-bundle",
          version: 1,
          protocol: "claude-code",
          resources: ["data/shared.txt"],
          source: { fqn: "@acme/hooks/audit", version: "1.0.0", implementation: "claude" },
          executionRoot: "bundle-root",
        }),
      );
      const outside = tempDir("hook-import-outside-");
      nodeFs.writeFileSync(nodePath.join(root, "data/shared.txt"), "payload\n");
      const selected = nodePath.join(root, file);
      const external = nodePath.join(outside, nodePath.basename(file));
      nodeFs.renameSync(selected, external);
      nodeFs.symlinkSync(external, selected);
      const alias = nodePath.join(outside, "bundle");
      nodeFs.symlinkSync(root, alias);

      const failure = yield* importBundle(alias).pipe(Effect.flip);
      expect(failure).toMatchObject({ detail });
    }).pipe(Effect.provide(NativePlatformTest)),
  );
});
