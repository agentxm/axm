import { selectionSummaryDoc } from "../../cli-runtime/extension-selection-interaction-live.js";
import { installDestinations, verdictDoc } from "../../operation-view.js";
import { workspaceChangesDoc } from "../../root/init/view.js";
import { installationSummaryDoc } from "../../root/shared/install-review.js";
import { promptTheme } from "../../screen/ask/prompt.js";
import { asciiGlyphs } from "../../screen/glyphs.js";
import {
  detailDoc,
  discoveryDoc,
  emphatic,
  type FormatLine,
  headingDoc,
  suggestionsDoc,
} from "../../screen/index.js";
import * as textFormat from "../../screen/paint-text.js";
import { galleryModule } from "./fixture.js";

// Settled answers only. The PTY journey exercises the live Effect prompts.
const controls: FormatLine = (style, indent) => {
  const theme = promptTheme(style.colors, style.glyphs === asciiGlyphs, style.palette);
  return textFormat.multiSelectHelp(theme.arrowUp + theme.arrowDown)(style, indent);
};

const answer =
  (question: string, value: string): FormatLine =>
  (style, indent) => {
    const theme = promptTheme(style.colors, style.glyphs === asciiGlyphs, style.palette);
    return textFormat.paragraph({
      text: [
        { text: theme.tick, tone: "ok" },
        ...emphatic(` ${question}`),
        { text: ` ${theme.ellipsis} `, tone: "dim" },
        { text: value, tone: value === "yes" ? "neutral" : "ok" },
      ],
    })(style, indent);
  };

const labels = ["code-review"];
const paths = [".agents/skills/code-review"];
const agents = ["antigravity"];
const source = "mattpocock/skills";

export default galleryModule({
  name: "setup-install",
  doc: [
    ...discoveryDoc(`Resolved ${source}`),
    ...selectionSummaryDoc([{ type: "skill", size: 27 }], 2),
    textFormat.blank,
    controls,
    answer("Select skills", "code-review"),
    textFormat.blank,
    ...headingDoc("Setting up axm-onboarding-test"),
    ...detailDoc("Detected 7 agents on this computer"),
    textFormat.blank,
    controls,
    answer("Select agents", "Antigravity App"),
    answer("Project instructions", "AGENTS.md (recommended)"),
    textFormat.blank,
    ...installationSummaryDoc({ source, labels, skills: true, agents }, paths),
    ...workspaceChangesDoc(
      [
        {
          target: "axm.json",
          action: "create",
          detail: {
            _tag: "settings",
            agentIds: agents,
            instructionFiles: { fileName: "AGENTS.md" },
          },
        },
        { target: "axm.lock", action: "create", detail: { _tag: "acceptedResolution" } },
        {
          target: "agent_extensions/registry.agentxm.ai/@agentxm/skills/axm",
          action: "create",
          detail: { _tag: "bundledSkill" },
        },
        {
          target: ".agents/skills/axm",
          action: "create",
          detail: { _tag: "bundledSkill" },
          agentIds: agents,
        },
        {
          target: "AGENTS.md",
          action: "skip",
          detail: { _tag: "instructionSource", deferred: true },
        },
      ],
      false,
    ),
    ...detailDoc("Workspace setup will remain if installation fails."),
    ...detailDoc("Telemetry is off."),
    textFormat.blank,
    answer("Set up project and install code-review?", "yes"),
    textFormat.blank,
    ...verdictDoc({
      tone: "ok",
      ledger: false,
      verdict: "Installed code-review for Antigravity App",
      aside: [],
    }),
    ...installDestinations(labels, paths),
    ...suggestionsDoc([{ cmd: "axm skills show code-review", description: "Inspect this skill" }]),
  ],
});
