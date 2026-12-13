import * as Schema from "effect/Schema";
import {
  DiagnosticReviewDocumentSchema,
  DiagnosticExportDocumentSchema,
} from "./root/diagnostics/command.js";
import { HookTestResultSchema } from "@agentxm/workspace-kernel/operations";
import {
  LoginResultSchema,
  DeviceLoginPendingResultSchema,
} from "@agentxm/registry-access/authentication";
import {
  RegistryTransitionSchema,
  ReleaseVerificationDocumentSchema,
} from "@agentxm/workspace-features/publishing";
import { VisibilityEvaluationSchema } from "@agentxm/registry-protocol/unstable/publish";
import { ExtensionInventoryDocumentSchema } from "@agentxm/workspace-features/inspection";
import { PublishPayloadSchema } from "./root/publish/result.js";
import { PlanResolutionPayloadSchema } from "./operation-output.js";
import { AgentCapabilitiesOutputSchema } from "./root/agents/capabilities.js";
import { AgentsListOutputSchema } from "./root/agents/list.js";
import { LoginNoOpResultSchema } from "./root/auth/login.js";
import { LogoutResultSchema } from "./root/auth/logout.js";
import { RevokeTokenResultSchema, TokenListDocumentSchema } from "./root/auth/token.js";
import { WhoamiDocumentSchema } from "./root/auth/whoami.js";
import {
  CachePruneOutputSchema,
  CacheStatusOutputSchema,
  CacheVerifyOutputSchema,
} from "./root/cache/command.js";
import { DiscoverOutputSchema } from "@agentxm/workspace-features/discovery";
import { HelpIndexResultSchema, HelpTopicResultSchema } from "./root/help/contracts.js";
import {
  KnowledgeConceptGetOutputSchema,
  KnowledgeConceptCorpusChangingFailureSchema,
  KnowledgeConceptCursorFailureSchema,
  KnowledgeConceptQueryPageSchema,
  KnowledgeConceptRelatedOutputSchema,
  KnowledgeConceptResolveOutputSchema,
  KnowledgeConceptCapabilitiesOutputSchema,
  KnowledgeLintQueryResultSchema,
} from "@agentxm/workspace-features/knowledge-query";
import { LintJsonDocumentSchema } from "@agentxm/workspace-features/linting";
import { InstructionsStatusOutputSchema } from "./root/instructions.js";
import { SetupPayloadSchema } from "./root/setup.js";
import { ShareWorkspaceDocumentSchema } from "@agentxm/workspace-features/sharing";
import {
  ExtensionListDocumentSchema,
  LocalInspectionDocumentSchema,
  LocalCheckDocumentSchema,
  SubagentRenderResultSchema,
  KnowledgeListQueryResultSchema,
  McpServerListQueryResultSchema,
  ViewDocumentSchema,
  ViewFieldValueSchema,
} from "@agentxm/workspace-features/inspection";
import { UpgradePayloadSchema } from "./root/upgrade/handler.js";

// Discovery needs the family keys and the schemas, without exposing the
// renderers' private encoded types in the CLI declaration surface.
const payloads = <Id extends string>(schemas: Readonly<Record<Id, Schema.Top>>) => schemas;

/** Each family uses the same payload schemas its renderers encode. The
 * command tree imports only the family IDs, keeping discovery out of startup. */
export const resultPayloadSchemas = payloads({
  "plan-resolution": PlanResolutionPayloadSchema,
  publish: PublishPayloadSchema,
  "diagnostic-review": DiagnosticReviewDocumentSchema,
  "diagnostic-export": DiagnosticExportDocumentSchema,
  "hook-fixture-execution": HookTestResultSchema,
  "agents-list": AgentsListOutputSchema,
  "agent-capabilities": AgentCapabilitiesOutputSchema,
  login: Schema.Union([LoginResultSchema, LoginNoOpResultSchema, DeviceLoginPendingResultSchema]),
  logout: LogoutResultSchema,
  "token-list": TokenListDocumentSchema,
  "token-revoke": RevokeTokenResultSchema,
  whoami: WhoamiDocumentSchema,
  "cache-status": CacheStatusOutputSchema,
  "cache-verify": CacheVerifyOutputSchema,
  "cache-prune": CachePruneOutputSchema,
  discover: DiscoverOutputSchema,
  "extension-inventory": ExtensionInventoryDocumentSchema,
  "local-check": LocalCheckDocumentSchema,
  "release-verification": ReleaseVerificationDocumentSchema,
  "local-inspection": LocalInspectionDocumentSchema,
  "mcp-inventory": McpServerListQueryResultSchema,
  "subagent-show": Schema.Union([LocalInspectionDocumentSchema, SubagentRenderResultSchema]),
  "registry-transition": RegistryTransitionSchema,
  "help-topic": Schema.Union([HelpIndexResultSchema, HelpTopicResultSchema]),
  "knowledge-lint": KnowledgeLintQueryResultSchema,
  "knowledge-list": KnowledgeListQueryResultSchema,
  "knowledge-concept-get": Schema.Union([
    KnowledgeConceptGetOutputSchema,
    KnowledgeConceptCorpusChangingFailureSchema,
  ]),
  "knowledge-concept-query": Schema.Union([
    KnowledgeConceptQueryPageSchema,
    KnowledgeConceptCursorFailureSchema,
    KnowledgeConceptCorpusChangingFailureSchema,
  ]),
  "knowledge-concept-resolve": Schema.Union([
    KnowledgeConceptResolveOutputSchema,
    KnowledgeConceptCorpusChangingFailureSchema,
  ]),
  "knowledge-concept-related": Schema.Union([
    KnowledgeConceptRelatedOutputSchema,
    KnowledgeConceptCorpusChangingFailureSchema,
  ]),
  "knowledge-concept-capabilities": KnowledgeConceptCapabilitiesOutputSchema,
  "workspace-lint": LintJsonDocumentSchema,
  "extension-list": ExtensionListDocumentSchema,
  "instructions-status": InstructionsStatusOutputSchema,
  setup: SetupPayloadSchema,
  "workspace-share": ShareWorkspaceDocumentSchema,
  upgrade: UpgradePayloadSchema,
  "registry-view": Schema.Union([ViewDocumentSchema, ViewFieldValueSchema]),
  "visibility-evaluation": VisibilityEvaluationSchema,
});

export type ResultFamilyId = keyof typeof resultPayloadSchemas;
