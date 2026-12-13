import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { galleryModule } from "./fixture.js";

/**
 * One requested field (*Reference cases*, board `5 · View`, frame *One field
 * — raw on stdout, nothing else, so it composes*).
 *
 * The value alone, with no label, gutter or page around it, so
 * `axm view <extension> latest` pipes into another command.
 */
const refViewOneField: Lines = [textFormat.raw({ content: "1.4.0" })];

export default galleryModule({
  name: "ref-view--one-field",
  doc: refViewOneField,
  verbatim: "1.4.0",
  snapshotWidths: [80],
});
