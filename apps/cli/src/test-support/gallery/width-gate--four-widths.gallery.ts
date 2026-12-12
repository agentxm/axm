import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { galleryModule } from "./fixture.js";

/**
 * One gate's plan ledger at the four widths the design canvas draws it at
 * (*Width and height*, board `Width-gate`, frames *100 columns*, *80 columns*,
 * *60 to 79 columns*, *under 60 columns*).
 *
 * The columns carry the roles the canvas depends on: a required protected
 * name, a fixed preferred version, a fixed required plan, and an optional
 * elastic detail. Spare width flows to the detail, the detail drops first, and
 * the rows stack once the columns that are left no longer fit.
 *
 * The gate's own question belongs to the prompt work; the ledger and the
 * condition above it are what this fixture holds.
 */
const widthGateFourWidths: Lines = [
  textFormat.headline({
    tone: "neutral",
    text: [{ text: "Previewing install", bold: true }],
    aside: [{ text: "into this project" }, { text: "for claude-code and codex" }],
  }),
  textFormat.blank,
  textFormat.ledger({
    columns: [
      { header: "Extension", role: "name" },
      { header: "Version", role: "fixed", priority: "preferred" },
      { header: "Plan", role: "fixed", priority: "required" },
      { header: "Detail", role: "elastic", priority: "optional" },
    ],
    rows: [
      {
        mark: "create",
        cells: ["@acme/skills/code-review", "1.4.0", "install", "42 files, 380 KB"],
      },
      {
        mark: "create",
        cells: ["@acme/subagents/reviewer", "0.9.0", "install", "3 files, 4 KB"],
      },
      {
        mark: "create",
        cells: ["@acme/packs/review-kit", "2.1.0", "install", "after its 2 members"],
      },
      {
        mark: "update",
        cells: ["@acme/skills/triage", "1.9.4 to 2.0.1", "update", "publisher changed"],
      },
    ],
  }),
  textFormat.blank,
  textFormat.callout({
    tone: "warn",
    title: "Publisher identity changed for @acme/skills/triage",
  }),
];

export default galleryModule({
  name: "width-gate--four-widths",
  doc: widthGateFourWidths,
  // The widths the canvas draws this gate at, so each frame has a snapshot.
  snapshotWidths: [100, 80, 60, 44],
});
