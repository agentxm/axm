import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { waitDoc } from "../../screen/wait/view.js";
import { deviceSignIn, deviceSignInNowMs } from "./samples/handoff-waits.js";
import { galleryModule } from "./fixture.js";

/** Device instructions followed by the initial time remaining and available keys. */
const waitOpen: Lines = [
  ...deviceSignIn.brief,
  textFormat.blank,
  ...waitDoc(deviceSignIn, { open: true, copy: true }, { nowMs: deviceSignInNowMs }),
];

export default galleryModule({
  name: "wait-open",
  doc: waitOpen,
});
