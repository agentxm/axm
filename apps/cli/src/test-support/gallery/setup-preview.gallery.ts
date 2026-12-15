import type { Lines } from "../../screen/doc.js";
import { initPlanDoc, initResultDoc } from "../../root/init/view.js";
import { previewOutcome, setupOpening, syncedPlan } from "./samples/setup-records.js";
import { galleryModule } from "./fixture.js";

/**
 * `axm init --preview`: the same title and plan ledger an interactive setup
 * gates on, with the defaults it took in the verdict's aside and the explicit
 * command that applies exactly this candidate.
 */
const setupPreview: Lines = [
  ...setupOpening(true),
  ...initPlanDoc(syncedPlan),
  ...initResultDoc(previewOutcome, {
    settingsExist: false,
    verbosity: "normal",
    suggestions: [
      {
        description: "Initialize workspace",
        cmd: "axm init --yes --non-interactive --scope project --agent claude-code --agent codex --agent cursor --agent grok-cli --instructions AGENTS.md",
      },
    ],
    displayDirectory: (directory) => directory,
  }),
];

export default galleryModule({
  name: "setup-preview",
  doc: setupPreview,
});
