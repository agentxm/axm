import { lintFrame } from "./samples/lint-findings.js";
import { galleryModule } from "./fixture.js";

/** A clean local run still reports the registry constraint. */
const refLintDrifted = lintFrame([], {
  driftBanner: ["skill/description-present", "pack/member-pinned"],
});

export default galleryModule({
  name: "ref-lint--drifted",
  doc: refLintDrifted,
});
