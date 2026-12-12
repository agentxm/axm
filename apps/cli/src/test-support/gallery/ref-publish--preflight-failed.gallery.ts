import type { PublishResultItem } from "@agentxm/workspace-features/publishing";

import { codeReview, publishFrame } from "./samples/publish-results.js";
import { galleryModule } from "./fixture.js";

const failed: PublishResultItem = {
  id: codeReview.id,
  owner: codeReview.owner,
  type: codeReview.type,
  name: codeReview.name,
  phase: "selection",
  action: "error",
  status: "failed",
  reason: "candidate_invalid",
  message: "skill.json is missing a required version.",
};

/** A preview that finds a package problem before any upload begins. */
const refPublishPreflightFailed = publishFrame(
  {
    mode: "preview",
    results: [failed],
  },
  {
    exitCode: 1,
    suggestions: [
      {
        description: "Preview again after adding the version",
        cmd: "axm publish @acme/skills/code-review --preview",
      },
    ],
  },
);

export default galleryModule({
  name: "ref-publish--preflight-failed",
  doc: refPublishPreflightFailed,
});
