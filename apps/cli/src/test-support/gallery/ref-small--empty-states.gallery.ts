import { emptyInventory } from "../../root/list/view.js";
import { emptyDoc } from "../../screen/templates.js";
import { galleryModule } from "./fixture.js";

export default galleryModule(
  { name: "ref-small--empty-states", doc: emptyDoc(emptyInventory("empty-project")) },
  { name: "ref-small--no-workspace", doc: emptyDoc(emptyInventory("no-workspace")) },
);
