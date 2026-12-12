import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { waitSettled } from "../../screen/wait/view.js";
import type { WaitView } from "../../screen/wait/wait.js";
import { galleryModule } from "./fixture.js";

const publicationAuthorization: WaitView = {
  subject: "publication-authorization",
  detail: "waiting on you",
  label: "Publication authorization",
  status: "Waiting for approval",
  brief: [],
  expiresAtMs: 600_000,
};

/**
 * What a wait leaves behind once the person has acted: one record line whose
 * elapsed time sits at the value column, beside the answers of the same run.
 */
const waitSettledFixture: Lines = [
  ...waitSettled({ ...publicationAuthorization, label: "Terminal sign-in" }, 48_200),
  textFormat.headline({ tone: "ok", text: "Signed in as @acme" }),
  textFormat.blank,
  ...waitSettled(publicationAuthorization, 12_400),
  textFormat.headline({ tone: "warn", text: "Publication declined. Nothing uploaded." }),
];

export default galleryModule({
  name: "wait-settled",
  doc: waitSettledFixture,
});
