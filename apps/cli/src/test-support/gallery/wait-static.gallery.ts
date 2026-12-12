import type { Lines } from "../../screen/doc.js";
import { waitDoc } from "../../screen/wait/view.js";
import { deviceSignIn, deviceSignInNowMs } from "./samples/handoff-waits.js";
import { galleryModule } from "./fixture.js";

/** A static wait keeps the deadline without suggesting interactive keys. */
const waitStatic: Lines = [
  ...deviceSignIn.brief,
  ...waitDoc(deviceSignIn, undefined, { nowMs: deviceSignInNowMs }),
];

export default galleryModule({
  name: "wait-static",
  doc: waitStatic,
});
