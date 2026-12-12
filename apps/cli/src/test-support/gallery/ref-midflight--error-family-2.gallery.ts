import * as textFormat from "../../screen/paint-text.js";
import { ScaffoldNameInvalid } from "@agentxm/workspace-features/authoring";

import { makeAppError } from "../../app-error/index.js";
import { appErrorDoc } from "../../app-error/view.js";
import { toAppError } from "../../app-error/conversions.js";
import type { Lines } from "../../screen/doc.js";
import { galleryModule } from "./fixture.js";

/**
 * The error family, part 2 (*Reference cases*, board `4 · Going wrong
 * mid-flight`, frame *The error family, part 2 — validation lists its fields;
 * a defect asks for a report*).
 *
 * A validation failure lists the input it rejected as a field instead of
 * restating it in a sentence; a usage problem points at help; and a defect
 * reads as an internal problem whose recovery is the report link.
 */
const defect = new Error("Cannot read properties of undefined (reading 'agents')");
const refMidflightErrorFamily2: Lines = [
  ...appErrorDoc(
    toAppError(
      new ScaffoldNameInvalid({
        subject: "skill",
        name: "Code Review!",
        maxLength: 64,
      }),
    ),
  ),
  textFormat.blank,
  ...appErrorDoc(
    makeAppError({
      code: "usage",
      title: "Unrecognized flag --staged",
      detail: "Unrecognized flag --staged",
      recover: "See the flags the command takes",
      cmd: "axm list --help",
    }),
  ),
  textFormat.blank,
  ...appErrorDoc(
    makeAppError({
      code: "internal",
      detail: defect.message,
      cause: defect,
      diagnosticId: "43b978a0-4a40-4e2c-9d2d-333b8382ba22",
    }),
  ),
];

export default galleryModule({
  name: "ref-midflight--error-family-2",
  doc: refMidflightErrorFamily2,
});
