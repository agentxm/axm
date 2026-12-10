import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { afterEach, beforeEach } from "vitest";
import { extensionName, handle } from "../testing.js";
import { selectCanonicalTreeForReuse, type RequestedCanonicalRef } from "../index.js";
import type { LockEntry } from "./lock-entry.js";
import { computeMaterializedTreeIntegrity } from "./materialized-tree.js";

layer(NodeServices.layer, { excludeTestServices: true })("accepted canonical reuse", (it) => {
  let root: string;

  beforeEach(() => {
    root = nodeFs.realpathSync(nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-reuse-")));
  });
  afterEach(() => nodeFs.rmSync(root, { recursive: true, force: true }));

  const requested: RequestedCanonicalRef = { refType: "local", name: "review" };
  const decide = (force: boolean) =>
    Effect.gen(function* () {
      const canonicalPath = nodePath.join(root, "review");
      nodeFs.mkdirSync(canonicalPath);
      nodeFs.writeFileSync(nodePath.join(canonicalPath, "SKILL.md"), "# Review\n");
      const treeIntegrity = yield* computeMaterializedTreeIntegrity(canonicalPath);
      const accepted: LockEntry = {
        source: { type: "path", path: "review" },
        identity: { owner: handle("@acme"), name: extensionName("review") },
        resolved: { tree: treeIntegrity },
        treeIntegrity,
      };
      const inspect = selectCanonicalTreeForReuse({
        canonicalPath,
        requested,
        accepted: Option.some(accepted),
        force,
      });
      const reusable =
        inspect === undefined
          ? Option.none()
          : Option.map(yield* inspect(), (tree) => tree.treeIntegrity);
      return { reusable, treeIntegrity };
    });

  it.effect("reuses a tree matching the accepted integrity", () =>
    Effect.gen(function* () {
      const decided = yield* decide(false);
      expect(decided.reusable).toEqual(Option.some(decided.treeIntegrity));
    }),
  );

  it.effect("refuses reuse when forced", () =>
    Effect.gen(function* () {
      const decided = yield* decide(true);
      expect(decided.reusable).toEqual(Option.none());
    }),
  );
});
