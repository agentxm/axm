import {
  floatingMember,
  lintFrame,
  missingDescription,
  missingAlias,
} from "./samples/lint-findings.js";
import { galleryModule } from "./fixture.js";

/**
 * `axm lint --fix` (*Reference cases*, board `3 · Lint`, frame *lint --fix — a
 * fix is an ordinary change row; what remains is an ordinary finding*).
 *
 * What the fix repaired is an ordinary `~` change row marked `fixed`, below
 * the findings that remain. The verdict claims what was fixed and counts what
 * still needs a person, with the exit code the remaining error sets.
 */
const refLintFix = lintFrame([missingDescription, floatingMember], {
  fix: true,
  repaired: [missingAlias],
});

export default galleryModule({
  name: "ref-lint--fix",
  doc: refLintFix,
});
