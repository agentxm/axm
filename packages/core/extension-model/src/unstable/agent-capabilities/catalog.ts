/**
 * Agent capability catalog.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type { AgentId, ConfigurableAgentId, HostedAgentId } from "./identity.js";
import type { Agent } from "./schema.js";
import { adalAgent } from "./data/agents/adal.js";
import { aiderDeskAgent } from "./data/agents/aider-desk.js";
import { ampAgent } from "./data/agents/amp.js";
import { antigravityAgent } from "./data/agents/antigravity.js";
import { antigravityCliAgent } from "./data/agents/antigravity-cli.js";
import { augmentAgent } from "./data/agents/augment.js";
import { chatgptAgent } from "./data/agents/chatgpt.js";
import { claudeAiAgent } from "./data/agents/claude-ai.js";
import { claudeCodeAgent } from "./data/agents/claude-code.js";
import { clineAgent } from "./data/agents/cline.js";
import { codeartsAgentAgent } from "./data/agents/codearts-agent.js";
import { codebuddyAgent } from "./data/agents/codebuddy.js";
import { codemakerAgent } from "./data/agents/codemaker.js";
import { codestudioAgent } from "./data/agents/codestudio.js";
import { codexAgent } from "./data/agents/codex.js";
import { commandCodeAgent } from "./data/agents/command-code.js";
import { continueAgent } from "./data/agents/continue.js";
import { cortexAgent } from "./data/agents/cortex.js";
import { coworkAgent } from "./data/agents/cowork.js";
import { crushAgent } from "./data/agents/crush.js";
import { cursorAgent } from "./data/agents/cursor.js";
import { deepagentsAgent } from "./data/agents/deepagents.js";
import { devinAgent } from "./data/agents/devin.js";
import { dextoAgent } from "./data/agents/dexto.js";
import { droidAgent } from "./data/agents/droid.js";
import { firebenderAgent } from "./data/agents/firebender.js";
import { forgecodeAgent } from "./data/agents/forgecode.js";
import { geminiCliAgent } from "./data/agents/gemini-cli.js";
import { geminiAppAgent } from "./data/agents/gemini-app.js";
import { githubCopilotCliAgent } from "./data/agents/github-copilot-cli.js";
import { gooseAgent } from "./data/agents/goose.js";
import { grokCliAgent } from "./data/agents/grok-cli.js";
import { hermesAgent } from "./data/agents/hermes.js";
import { iflowCliAgent } from "./data/agents/iflow-cli.js";
import { ibmBobAgent } from "./data/agents/ibm-bob.js";
import { junieAgent } from "./data/agents/junie.js";
import { lingmaAgent } from "./data/agents/lingma.js";
import { kiloAgent } from "./data/agents/kilo.js";
import { kimiCliAgent } from "./data/agents/kimi-cli.js";
import { kiroCliAgent } from "./data/agents/kiro-cli.js";
import { kodeAgent } from "./data/agents/kode.js";
import { mcpjamAgent } from "./data/agents/mcpjam.js";
import { mistralVibeAgent } from "./data/agents/mistral-vibe.js";
import { minimaxCodeAgent } from "./data/agents/minimax-code.js";
import { muxAgent } from "./data/agents/mux.js";
import { neovateAgent } from "./data/agents/neovate.js";
import { openclawAgent } from "./data/agents/openclaw.js";
import { opencodeAgent } from "./data/agents/opencode.js";
import { openhandsAgent } from "./data/agents/openhands.js";
import { onaAgent } from "./data/agents/ona.js";
import { piAgent } from "./data/agents/pi.js";
import { pochiAgent } from "./data/agents/pochi.js";
import { qoderAgent } from "./data/agents/qoder.js";
import { qoderCnAgent } from "./data/agents/qoder-cn.js";
import { qwenCodeAgent } from "./data/agents/qwen-code.js";
import { replitAgent } from "./data/agents/replit.js";
import { rooAgent } from "./data/agents/roo.js";
import { rovodevAgent } from "./data/agents/rovodev.js";
import { tabnineCliAgent } from "./data/agents/tabnine-cli.js";
import { traeCnAgent } from "./data/agents/trae-cn.js";
import { traeAgent } from "./data/agents/trae.js";
import { warpAgent } from "./data/agents/warp.js";
import { windsurfAgent } from "./data/agents/windsurf.js";
import { zencoderAgent } from "./data/agents/zencoder.js";
import { zedAgent } from "./data/agents/zed.js";
import { zenflowAgent } from "./data/agents/zenflow.js";
import { fxAgent } from "./data/agents/fx.js";
import { museCodeAgent } from "./data/agents/muse-code.js";
import { mimoCodeAgent } from "./data/agents/mimo-code.js";
import { coderAgentsAgent } from "./data/agents/coder-agents.js";

import { vscodeAgent } from "./data/agents/vscode.js";

const defineCatalog = <const T extends Record<string, Agent>>(
  entries: T & { readonly [K in keyof T]: { readonly id: K } },
): T => entries;

/** @experimental This API is unstable and may change without notice. */
export const CONFIGURABLE_AGENTS_BY_ID = defineCatalog({
  adal: adalAgent,
  fx: fxAgent,
  "muse-code": museCodeAgent,
  "mimo-code": mimoCodeAgent,
  "coder-agents": coderAgentsAgent,
  "aider-desk": aiderDeskAgent,
  amp: ampAgent,
  antigravity: antigravityAgent,
  "antigravity-cli": antigravityCliAgent,
  augment: augmentAgent,
  "claude-code": claudeCodeAgent,
  cline: clineAgent,
  "codearts-agent": codeartsAgentAgent,
  codebuddy: codebuddyAgent,
  codemaker: codemakerAgent,
  codestudio: codestudioAgent,
  codex: codexAgent,
  "command-code": commandCodeAgent,
  continue: continueAgent,
  cortex: cortexAgent,
  crush: crushAgent,
  cursor: cursorAgent,
  deepagents: deepagentsAgent,
  devin: devinAgent,
  dexto: dextoAgent,
  droid: droidAgent,
  firebender: firebenderAgent,
  forgecode: forgecodeAgent,
  "gemini-cli": geminiCliAgent,
  "github-copilot-cli": githubCopilotCliAgent,
  goose: gooseAgent,
  "grok-cli": grokCliAgent,
  hermes: hermesAgent,
  "ibm-bob": ibmBobAgent,
  "iflow-cli": iflowCliAgent,
  junie: junieAgent,
  lingma: lingmaAgent,
  kilo: kiloAgent,
  "kimi-cli": kimiCliAgent,
  "kiro-cli": kiroCliAgent,
  kode: kodeAgent,
  mcpjam: mcpjamAgent,
  "minimax-code": minimaxCodeAgent,
  "mistral-vibe": mistralVibeAgent,
  mux: muxAgent,
  neovate: neovateAgent,
  openclaw: openclawAgent,
  opencode: opencodeAgent,
  openhands: openhandsAgent,
  ona: onaAgent,
  pi: piAgent,
  vscode: vscodeAgent,
  pochi: pochiAgent,
  qoder: qoderAgent,
  "qoder-cn": qoderCnAgent,
  "qwen-code": qwenCodeAgent,
  replit: replitAgent,
  roo: rooAgent,
  rovodev: rovodevAgent,
  "tabnine-cli": tabnineCliAgent,
  "trae-cn": traeCnAgent,
  trae: traeAgent,
  warp: warpAgent,
  windsurf: windsurfAgent,
  zencoder: zencoderAgent,
  zed: zedAgent,
  zenflow: zenflowAgent,
} satisfies Record<ConfigurableAgentId, Agent>);

/** @experimental This API is unstable and may change without notice. */
export const HOSTED_AGENTS_BY_ID = defineCatalog({
  chatgpt: chatgptAgent,
  "claude-ai": claudeAiAgent,
  cowork: coworkAgent,
  "gemini-app": geminiAppAgent,
} satisfies Record<HostedAgentId, Agent>);

/** @experimental This API is unstable and may change without notice. */
export const AGENTS_BY_ID = defineCatalog({
  ...CONFIGURABLE_AGENTS_BY_ID,
  ...HOSTED_AGENTS_BY_ID,
});

/** @experimental This API is unstable and may change without notice. */
export const AGENTS = Object.values(AGENTS_BY_ID);

/**
 * Look up a known agent, including hosted agents. Decode untrusted IDs with AgentIdSchema
 * before lookup.
 *
 * @example
 * ```ts
 * import { agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * agentById("codex").capabilities.skill;
 * ```
 */
export const agentById = (id: AgentId): Agent => AGENTS_BY_ID[id];
