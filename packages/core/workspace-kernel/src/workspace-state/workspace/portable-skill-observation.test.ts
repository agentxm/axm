/**
 * Observing an accepted Skill without an owner judges its SKILL.md readable
 * and its tree accepted. The strict walk that hashes the tree never follows
 * links, so a SKILL.md link to a directory must still be judged unreadable.
 */

import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { afterEach, beforeEach } from "vitest";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import { workObservations } from "../../locations/testing.js";
import { extensionName, handle } from "../testing.js";
import { publishedCanonicalIsInstalled } from "./observed-installed.js";
import {
  canonicalPathForAcceptedExtension,
  observeCanonicalExtensionCapturing,
  type CanonicalObservationStatus,
} from "./canonical-observation.js";
import { UNCONSTRAINED_DESIRED_NODE, type DesiredExtensionNode } from "./desired-state-graph.js";
import { resolveProjectWorkspaceLayout } from "./layout.js";
import type { LockEntry } from "./lock-entry.js";
import { computeMaterializedTreeIntegrity, TreeIntegritySchema } from "./materialized-tree.js";

const source = "github:acme/tools//skills/review@main";
const desired: DesiredExtensionNode = {
  type: "skill",
  name: "review",
  identity: { authority: "git", locator: source },
  source,
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source, enabled: true }],
};

const placeholderTreeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);

const acceptedRow = (treeIntegrity: LockEntry["treeIntegrity"]): LockEntry => ({
  source: {
    type: "git",
    url: new URL("https://github.com/acme/tools.git"),
    revision: "main",
    path: "skills/review",
    distribution: { format: "claude", packageRoot: ".", componentPath: "src" },
  },
  identity: { name: extensionName("review") },
  resolved: { commit: "commit-1", tree: "tree-1" },
  treeIntegrity,
});

layer(NodeServices.layer, { excludeTestServices: true })("portable Skill observation", (it) => {
  let root: string;

  beforeEach(() => {
    root = nodeFs.realpathSync(
      nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-portable-skill-")),
    );
  });
  afterEach(() => nodeFs.rmSync(root, { recursive: true, force: true }));

  /** Lay out the canonical tree with `prepare`, accept the tree it leaves, then observe once. */
  const observe = (prepare: (canonical: string) => void) =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(path, root), {
        owner: handle("@acme"),
      });
      const canonical = canonicalPathForAcceptedExtension(
        path,
        layout,
        desired,
        acceptedRow(placeholderTreeIntegrity),
      );
      if (canonical === undefined) return yield* Effect.die("Expected a portable canonical root");
      nodeFs.mkdirSync(canonical, { recursive: true });
      prepare(canonical);
      const accepted = acceptedRow(yield* computeMaterializedTreeIntegrity(canonical));
      const { observation } = yield* observeCanonicalExtensionCapturing({
        layout,
        desired,
        accepted,
      }).pipe(workObservations(false).provide);
      return observation.status;
    });

  it.effect(
    "accepts the published portable plugin tree and refuses a changed payload at the same location",
    () =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(path, root), {
          owner: handle("@acme"),
        });
        const canonical = canonicalPathForAcceptedExtension(
          path,
          layout,
          desired,
          acceptedRow(placeholderTreeIntegrity),
        );
        if (canonical === undefined) return yield* Effect.die("Expected a portable canonical root");
        const file = nodePath.join(canonical, "src", "SKILL.md");
        nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
        nodeFs.writeFileSync(file, "# Original\n");
        const accepted = acceptedRow(yield* computeMaterializedTreeIntegrity(canonical));
        const observed = publishedCanonicalIsInstalled(layout, "skill", "review", accepted);
        expect(yield* observed).toBe(true);
        expect(yield* publishedCanonicalIsInstalled(layout, "skill", "other", accepted)).toBe(
          false,
        );
        nodeFs.writeFileSync(file, "# Replaced\n");
        expect(yield* observed).toBe(false);
      }),
  );

  it.effect("judges a contained link from SKILL.md to a directory corrupt, not usable", () =>
    Effect.gen(function* () {
      const status = yield* observe((canonical) => {
        nodeFs.mkdirSync(nodePath.join(canonical, "src", "docs"), { recursive: true });
        nodeFs.writeFileSync(nodePath.join(canonical, "src", "docs", "guide.md"), "Guide\n");
        nodeFs.symlinkSync("docs", nodePath.join(canonical, "src", "SKILL.md"));
      });
      expect(status).toBe<CanonicalObservationStatus>("corrupt");
    }),
  );
});
