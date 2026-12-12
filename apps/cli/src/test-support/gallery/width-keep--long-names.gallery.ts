import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { galleryModule } from "./fixture.js";

/** At 60 columns, retain the whole identifier and stack its version and action. */
const widthKeepLongNames: Lines = [
  textFormat.ledger({
    columns: [
      { header: "Extension", role: "name" },
      { header: "Version", role: "fixed", priority: "preferred" },
      { header: "Plan", role: "fixed", priority: "required" },
    ],
    rows: [
      {
        mark: "create",
        cells: ["@acme-enterprise/skills/audits/soc2-review", "1.4.0", "install"],
      },
      {
        mark: "create",
        cells: ["@acme/skills/code-review", "1.4.0", "install"],
      },
    ],
  }),
];

export default galleryModule({
  name: "width-keep--long-names",
  doc: widthKeepLongNames,
  // The width the canvas draws this frame at.
  snapshotWidths: [60],
});
