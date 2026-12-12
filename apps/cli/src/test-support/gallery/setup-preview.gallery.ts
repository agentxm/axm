import type { Lines } from "../../screen/doc.js";
import { setupPlanDoc, setupResultDoc } from "../../root/setup/view.js";
import { previewOutcome, setupOpening, syncedPlan } from "./samples/setup-records.js";
import { galleryModule } from "./fixture.js";

/**
 * `axm setup --preview`: the same title and plan ledger an interactive setup
 * gates on, with the defaults it took in the verdict's aside and the explicit
 * command that applies exactly this candidate.
 */
const setupPreview: Lines = [
  ...setupOpening(true),
  ...setupPlanDoc(syncedPlan),
  ...setupResultDoc(previewOutcome, {
    verbosity: "normal",
    suggestions: [
      {
        description: "Apply setup",
        cmd: "axm setup --yes --non-interactive --scope project --agent claude-code --agent codex --agent cursor --instructions AGENTS.md",
      },
    ],
    displayDirectory: (directory) => directory,
  }),
];

export default galleryModule({
  name: "setup-preview",
  doc: setupPreview,
});
