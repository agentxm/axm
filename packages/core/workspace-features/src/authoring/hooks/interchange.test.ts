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

  it.effect("refuses a resource that escapes a symlinked bundle directory", () =>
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
      nodeFs.writeFileSync(nodePath.join(outside, "shared.txt"), "outside\n");
      nodeFs.symlinkSync(
        nodePath.join(outside, "shared.txt"),
        nodePath.join(root, "data/shared.txt"),
      );
      const alias = nodePath.join(outside, "bundle");
      nodeFs.symlinkSync(root, alias);

      const failure = yield* prepareNativeHookImport({
        source: alias,
        protocol: "claude-code",
        target: {
          owner: decodeHandleSync("@acme"),
          type: "hook",
          name: decodeExtensionNameSync("audit"),
        },
      }).pipe(Effect.flip);

      expect(failure).toMatchObject({
        detail: "Hook resource escapes its source package: data/shared.txt.",
      });
    }).pipe(Effect.provide(NativePlatformTest)),
  );
});
