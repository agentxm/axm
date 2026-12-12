import {
  floatingMember,
  lintFrame,
  missingDescription,
  staleLockfile,
} from "./samples/lint-findings.js";
import { galleryModule } from "./fixture.js";

/** Quiet keeps errors and explains any warnings left out. */
const refLintQuiet = lintFrame([staleLockfile, missingDescription, floatingMember], {
  verbosity: "quiet",
});

export default galleryModule({
  name: "ref-lint--quiet",
  doc: refLintQuiet,
});
