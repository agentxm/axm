import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { emptyInventory } from "../../root/list/view.js";
import { emptyDoc } from "../../screen/templates.js";
import { galleryModule } from "./fixture.js";

/**
 * Empty and first-run inventories (*Reference cases*, board `7 · Smaller
 * cases`, frame *Empty and first-run states — say what is true, then the one
 * next step*).
 *
 * An empty workspace points at `axm discover`; a directory with no workspace
 * points at `axm setup`. The canvas draws the second as an error; `axm list`
 * reads a missing workspace as an empty inventory and succeeds, so it stays a
 * plain state.
 */
const refSmallEmptyStates: Lines = [
  textFormat.section({ children: emptyDoc(emptyInventory("empty-project")) }),
  textFormat.section({ children: emptyDoc(emptyInventory("no-workspace")) }),
];

export default galleryModule({
  name: "ref-small--empty-states",
  doc: refSmallEmptyStates,
});
