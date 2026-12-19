import {
  deriveOperationOutcome,
  makeOperationResult,
  operationPresentation,
  recoverySwitch,
  renderSuggestedAction,
  type OperationResult,
} from "@agentxm/workspace-kernel/operations";
import * as Option from "effect/Option";

import { settledNextActions } from "../../operation-output.js";
import { operationDoc, planDoc } from "../../operation-view.js";
import { galleryModule, stressWidths } from "./fixture.js";
import { anArtifact, aPackMember, anUnchangedUnit, updateVerb } from "./samples/builders.js";

const pack = "@acme/packs/maintenance";
const agents = ["claude-code", "codex", "opencode", "cursor"];

/**
 * `axm update --preview` over a workspace with a pack whose new release adds
 * members and advances others, and a skill that follows a Git branch.
 * Rows show a pack's additions before its updates. The ledger counts
 * unchanged extensions and excludes inline connections.
 */
const preview: OperationResult<unknown> = makeOperationResult({
  name: "Update configured extensions",
  description: Option.none(),
  mode: "preview",
  presentation: operationPresentation(updateVerb),
  atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
  stagedPermissionCheck: true,
  releaseAge: {
    evaluatedAt: "2026-09-21T18:00:00Z",
    holdbacks: [],
    bypasses: [pack, "@acme/skills/generalize"].map((target) => ({
      target,
      packageKey: target,
      proposedBy: [pack],
      dependencyPath: target === pack ? [pack] : [pack, target],
      candidateVersion: target === pack ? "0.6.0" : "0.2.0",
      reason: "minimum-release-age",
      bypassCause: "exclude",
      exemptionScope: "project",
      publishedAt: "2026-09-21T16:44:00Z",
      eligibleAt: "2026-09-22T16:44:00Z",
      minimumReleaseAgeSeconds: 86_400,
    })),
  },
  units: [
    {
      id: "skill:react-router",
      label: "skills/react-router",
      state: "ready",
      proposal: "updated",
      artifact: {
        // A Git source names the commits it moves between.
        ...anArtifact("skills/react-router", "updated", {
          version: "0cdfce8",
          previousVersion: "954972d",
          agents,
        }),
        targets: [".agents", ".claude", ".opencode", ".cursor"].map((root) => ({
          path: `${root}/skills/react-router`,
          change: "updated" as const,
        })),
      },
    },
    {
      id: pack,
      label: pack,
      state: "ready",
      proposal: "updated",
      artifact: {
        ...anArtifact(pack, "updated", { version: "0.6.0", previousVersion: "0.4.0", agents }),
        members: [
          aPackMember("pack:@acme/maintenance", pack, "updated", "0.6.0", "0.4.0"),
          aPackMember("skill:align", "skills/align", "updated", "0.2.0", "0.1.2"),
          aPackMember("skill:prune", "skills/prune", "updated", "0.3.0", "0.2.2"),
          aPackMember("skill:reconcile", "skills/reconcile", "created", "0.2.0"),
          aPackMember("rule:complexity", "rules/complexity", "unchanged", "0.1.2"),
          aPackMember("skill:generalize", "skills/generalize", "created", "0.2.0"),
        ],
      },
    },
    { ...anUnchangedUnit("@acme/skills/okf", "0.4.2"), state: "ready", proposal: "unchanged" },
    { ...anUnchangedUnit("@acme/skills/testing", "0.3.0"), state: "ready", proposal: "unchanged" },
  ],
});

const doc = (verbosity: "normal" | "verbose") => {
  const next = settledNextActions(preview, deriveOperationOutcome(preview), undefined, {
    command: ["update"],
    arguments: [recoverySwitch("--preview", true)],
  });
  return [
    ...planDoc(preview, { verbosity }),
    ...operationDoc(preview, {
      verbosity,
      project: "platform-services",
      suggestions: next.map(renderSuggestedAction),
    }),
  ];
};

export default galleryModule(
  { name: "ref-update--preview", doc: doc("normal"), snapshotWidths: stressWidths },
  { name: "ref-update--preview-verbose", doc: doc("verbose"), snapshotWidths: stressWidths },
);
