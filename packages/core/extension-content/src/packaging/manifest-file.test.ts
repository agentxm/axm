import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";

import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { readExtensionManifest, readExtensionManifestCapture } from "../index.js";

const skillManifest = { owner: "@acme", type: "skill", name: "review", version: "1.0.0" };

layer(NodeServices.layer, { excludeTestServices: true })("readExtensionManifest", (it) => {
  it.effect("distinguishes missing, unreadable, and invalid JSON manifests", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const missing = yield* Effect.flip(readExtensionManifest(root, "skill"));
      expect(missing.code).toBe("manifest_missing");

      const manifestPath = path.join(root, "skill.json");
      yield* fs.makeDirectory(manifestPath);
      const unreadable = yield* Effect.flip(readExtensionManifest(root, "skill"));
      expect(unreadable.code).toBe("manifest_unreadable");

      yield* fs.remove(manifestPath, { recursive: true });
      yield* fs.writeFileString(manifestPath, "{not json");
      const invalid = yield* Effect.flip(readExtensionManifest(root, "skill"));
      expect(invalid.code).toBe("manifest_invalid_json");
    }).pipe(Effect.scoped),
  );

  it.effect("keeps a file in place of the package directory distinct from absence", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "file");
      yield* fs.writeFileString(file, "not a directory");
      const failure = yield* Effect.flip(readExtensionManifest(file, "skill"));
      expect(failure.code).toBe("manifest_unreadable");
    }).pipe(Effect.scoped),
  );

  it.effect("rejects a manifest that declares a different type", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(root, "skill.json"),
        JSON.stringify({ owner: "@acme", type: "subagent", name: "review", version: "1.0.0" }),
      );
      const wrongType = yield* Effect.flip(readExtensionManifest(root, "skill"));
      expect(wrongType.code).toBe("manifest_schema_invalid");
    }).pipe(Effect.scoped),
  );

  it.effect("rejects duplicate Hook keys before decoding the last value", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(root, "hook.json"),
        String.raw`{"type":"hook","bindings":{"guard":{},"gu\u0061rd":{}}}`,
      );
      expect((yield* Effect.flip(readExtensionManifest(root, "hook"))).code).toBe(
        "manifest_invalid_json",
      );
    }).pipe(Effect.scoped),
  );
  it.effect("rejects an obsolete native Hook field", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(root, "hook.json"),
        JSON.stringify({
          owner: "@acme",
          type: "hook",
          name: "audit",
          version: "1.0.0",
          fallback: "auto",
          bindings: {
            audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" },
          },
          implementations: [
            {
              id: "claude",
              protocol: "claude-code",
              bindings: [
                {
                  id: "audit",
                  event: "Stop",
                  handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
                },
              ],
            },
          ],
        }),
      );
      const failure = yield* Effect.flip(readExtensionManifest(root, "hook"));
      expect(failure.code).toBe("manifest_schema_invalid");
    }).pipe(Effect.scoped),
  );

  it.effect("fills only an absent owner from the caller's default", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const manifestPath = path.join(root, "skill.json");
      yield* fs.writeFileString(
        manifestPath,
        JSON.stringify({ type: "skill", name: "review", version: "1.0.0" }),
      );
      const defaultOwner = decodeHandleSync("@acme");
      const filled = yield* readExtensionManifest(root, "skill", { defaultOwner });
      expect(filled.identity.owner).toBe("@acme");
      expect(filled.raw).toMatchObject({ owner: "@acme" });

      yield* fs.writeFileString(manifestPath, JSON.stringify(skillManifest));
      const preserved = yield* readExtensionManifest(root, "skill", {
        defaultOwner: decodeHandleSync("@other"),
      });
      expect(preserved.identity.owner).toBe("@acme");
    }).pipe(Effect.scoped),
  );

  it.effect("returns the text of a manifest that fails to decode", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(path.join(root, "skill.json"), "{not json");
      const capture = yield* readExtensionManifestCapture(root, "skill");
      expect(capture.text).toEqual(Option.some("{not json"));
      expect(Result.isFailure(capture.result)).toBe(true);
    }).pipe(Effect.scoped),
  );

  it.effect("decodes received manifest bytes exactly as reading the file does", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const bytes = new Uint8Array([
        0xef,
        0xbb,
        0xbf,
        ...new TextEncoder().encode(JSON.stringify(skillManifest)),
      ]);
      yield* fs.writeFile(path.join(root, "skill.json"), bytes);
      const read = yield* readExtensionManifest(root, "skill").pipe(Effect.result);

      const received: Array<Uint8Array> = [];
      const fromBytes = yield* readExtensionManifest(root, "skill", {
        receiveBytes: (value) => {
          received.push(value);
        },
      }).pipe(Effect.result);
      expect(fromBytes).toEqual(read);
      expect(received.map((value) => Array.from(value))).toEqual([Array.from(bytes)]);
    }).pipe(Effect.scoped),
  );
});
