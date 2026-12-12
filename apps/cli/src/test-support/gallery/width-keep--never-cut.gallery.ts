import * as textFormat from "../../screen/paint-text.js";
import type { Lines } from "../../screen/doc.js";
import { galleryModule } from "./fixture.js";

/**
 * What a person copies is never cut (*Width and height*, board
 * `Width — never cut, never pad`, frame *What people copy is never cut*, drawn
 * at 60 columns).
 *
 * The authorization URL and the `next` command are both longer than the width.
 * Each takes a line of its own and overflows it whole, so a copy out of the
 * terminal still resolves and still runs: the painter never wraps, splits, or
 * ellipsizes a copyable value.
 */
const widthKeepNeverCut: Lines = [
  textFormat.callout({
    tone: "info",
    title: "Waiting for your approval in the browser",
    children: [
      textFormat.paragraph({
        text: [
          { text: "https://agentxm.ai/auth/publish-requests/pubreq_8f3k2q7d1m4x", copyable: true },
        ],
      }),
    ],
  }),
  textFormat.blank,
  textFormat.next({
    actions: [
      {
        description: "Install the reviewed extension",
        cmd: "axm install @acme-enterprise/skills/soc2-evidence-review --yes",
      },
    ],
  }),
];

export default galleryModule({
  name: "width-keep--never-cut",
  doc: widthKeepNeverCut,
  // The width the canvas draws this frame at, where both values overflow.
  snapshotWidths: [60],
});
