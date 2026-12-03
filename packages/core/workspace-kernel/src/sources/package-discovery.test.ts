import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions";
import { discoverExtensionPackages } from "./package-discovery.js";

const writeManifest = (dir: string, fileName: string, manifest: unknown) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, fileName), `${JSON.stringify(manifest, null, 2)}\n`);
};

describe("discoverExtensionPackages", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-package-discovery-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("filters by source FQN components", () =>
    Effect.gen(function* () {
      writeManifest(path.join(tempDir, "one"), "skill.json", {
        owner: "@acme",
        type: "skill",
        name: "review",
        version: "1.0.0",
      });
      writeManifest(path.join(tempDir, "two"), "skill.json", {
        owner: "@other",
        type: "skill",
        name: "review",
        version: "1.0.0",
      });

      const discovered = yield* discoverExtensionPackages(tempDir, {
        names: ["review"],
        owner: Option.some(decodeHandleSync("@acme")),
        type: "skill",
      }).pipe(Effect.provide(NodeServices.layer));

      expect(discovered).toHaveLength(1);
      const candidate = discovered[0];
      expect(candidate?.kind).toBe("manifest");
      if (candidate?.kind === "manifest") {
        expect(candidate.identity.owner).toBe("@acme");
      }
    }),
  );

  it.effect("uses only the source settings owner as a missing manifest owner default", () =>
    Effect.gen(function* () {
      fs.writeFileSync(
        path.join(tempDir, "axm.json"),
        JSON.stringify({ owner: "@source-owner", skills: { ignored: "./elsewhere" } }),
      );
      writeManifest(path.join(tempDir, "skills", "one"), "skill.json", {
        type: "skill",
        name: "review",
        version: "1.0.0",
      });

      const discovered = yield* discoverExtensionPackages(tempDir, {
        names: [],
        owner: Option.none(),
        type: "*",
      }).pipe(Effect.provide(NodeServices.layer));

      const candidate = discovered[0];
      expect(candidate?.kind).toBe("manifest");
      if (candidate?.kind === "manifest") {
        expect(candidate.identity.owner).toBe("@source-owner");
      }
      expect(discovered).toHaveLength(1);
    }),
  );

  it.effect("refuses duplicate manifest identities in one source", () =>
    Effect.gen(function* () {
      for (const directory of ["one", "two"]) {
        writeManifest(path.join(tempDir, directory), "skill.json", {
          owner: "@acme",
          type: "skill",
          name: "review",
          version: "1.0.0",
        });
      }

      const error = yield* Effect.flip(
        discoverExtensionPackages(tempDir, {
          names: [],
          owner: Option.none(),
          type: "*",
        }).pipe(Effect.provide(NodeServices.layer)),
      );

      expect(error.category).toBe("validation");
      expect(error.detail).toContain("@acme:skill:review");
    }),
  );
});
