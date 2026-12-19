import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import {
  makePlatformFileAccessor,
  platformCanonicalLintConfig,
  composePath,
  type ManifestRuleContext,
  type HookContent,
  type KnowledgeRuleContext,
  type McpServerContent,
  type PackContent,
  type SubagentContent,
  type RuleContent,
  evaluateContexts,
  hookRules,
  publishKnowledgeRules as knowledgeRules,
  mcpServerRules,
  packRules,
  ruleRules,
  subagentRules,
  type LintFinding,
} from "@agentxm/extension-content/lint";
import type { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { publishRefused } from "./errors.js";

interface PublishLintPlatform {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
}

export type PublishLintArgs =
  | {
      readonly type: "skill";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    }
  | {
      readonly type: "pack";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    }
  | {
      readonly type: "subagent";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    }
  | {
      readonly type: "mcp-server";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    }
  | {
      readonly type: "hook";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    }
  | {
      readonly type: "rule";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    }
  | {
      readonly type: "knowledge";
      readonly extensionDir: string;
      readonly manifestJson: unknown;
      readonly platform: PublishLintPlatform;
    };

interface PublishLintFinding {
  readonly path: string;
  readonly finding: LintFinding;
}

export const runPublishLintGate = (
  args: PublishLintArgs,
): Effect.Effect<void, OperationRefused> => {
  switch (args.type) {
    case "skill":
      // Skill admission is shared by authored and existing-directory archives.
      return Effect.void;
    case "pack":
      return evaluatePack(args).pipe(Effect.flatMap(failOnErrorFindings(args.type)));
    case "subagent":
      return evaluateSubagent(args).pipe(Effect.flatMap(failOnErrorFindings(args.type)));
    case "mcp-server":
      return evaluateMcpServer(args).pipe(Effect.flatMap(failOnErrorFindings(args.type)));
    case "hook":
      return evaluateHook(args).pipe(Effect.flatMap(failOnErrorFindings(args.type)));
    case "knowledge":
      return evaluateKnowledge(args).pipe(Effect.flatMap(failOnErrorFindings(args.type)));
    case "rule":
      return evaluateRule(args).pipe(Effect.flatMap(failOnErrorFindings(args.type)));
  }
};

const evaluatePack = (args: Extract<PublishLintArgs, { readonly type: "pack" }>) => {
  const files = makePlatformFileAccessor(args.platform, args.extensionDir);
  const context: ManifestRuleContext<PackContent> = {
    subject: { packJson: args.manifestJson },
    files,
    displayRoot: "",
  };
  return evaluateContexts(packRules, [context], platformCanonicalLintConfig).pipe(
    Effect.map((evaluated) => collectErrors(evaluated, (ctx) => ctx.displayRoot)),
  );
};

const evaluateSubagent = (args: Extract<PublishLintArgs, { readonly type: "subagent" }>) => {
  const files = makePlatformFileAccessor(args.platform, args.extensionDir);
  const context: ManifestRuleContext<SubagentContent> = {
    subject: { subagentJson: args.manifestJson },
    files,
    displayRoot: "",
  };
  return evaluateContexts(subagentRules, [context], platformCanonicalLintConfig).pipe(
    Effect.map((evaluated) => collectErrors(evaluated, (ctx) => ctx.displayRoot)),
  );
};

const evaluateMcpServer = (args: Extract<PublishLintArgs, { readonly type: "mcp-server" }>) => {
  const files = makePlatformFileAccessor(args.platform, args.extensionDir);
  const context: ManifestRuleContext<McpServerContent> = {
    subject: { mcpServerJson: args.manifestJson },
    files,
    displayRoot: "",
  };
  return evaluateContexts(mcpServerRules, [context], platformCanonicalLintConfig).pipe(
    Effect.map((evaluated) => collectErrors(evaluated, (ctx) => ctx.displayRoot)),
  );
};

const evaluateHook = (args: Extract<PublishLintArgs, { readonly type: "hook" }>) => {
  const files = makePlatformFileAccessor(args.platform, args.extensionDir);
  const context: ManifestRuleContext<HookContent> = {
    subject: { hookJson: args.manifestJson },
    files,
    displayRoot: "",
  };
  return evaluateContexts(hookRules, [context], platformCanonicalLintConfig).pipe(
    Effect.map((evaluated) => collectErrors(evaluated, (ctx) => ctx.displayRoot)),
  );
};

const evaluateRule = (args: Extract<PublishLintArgs, { readonly type: "rule" }>) => {
  const files = makePlatformFileAccessor(args.platform, args.extensionDir);
  const context: ManifestRuleContext<RuleContent> = {
    subject: { ruleJson: args.manifestJson },
    files,
    displayRoot: "",
  };
  return evaluateContexts(ruleRules, [context], platformCanonicalLintConfig).pipe(
    Effect.map((evaluated) => collectErrors(evaluated, (ctx) => ctx.displayRoot)),
  );
};

const evaluateKnowledge = (args: Extract<PublishLintArgs, { readonly type: "knowledge" }>) => {
  const files = makePlatformFileAccessor(args.platform, args.extensionDir);
  const context: KnowledgeRuleContext = {
    subject: { knowledgeJson: args.manifestJson },
    files,
    displayRoot: "",
  };
  return evaluateContexts(knowledgeRules, [context], platformCanonicalLintConfig).pipe(
    Effect.map((evaluated) => collectErrors(evaluated, (ctx) => ctx.displayRoot)),
  );
};

const collectErrors = <C>(
  evaluated: ReadonlyArray<{ readonly context: C; readonly findings: ReadonlyArray<LintFinding> }>,
  displayRoot: (context: C) => string,
): ReadonlyArray<PublishLintFinding> => {
  const out: Array<PublishLintFinding> = [];
  for (const entry of evaluated) {
    for (const finding of entry.findings) {
      if (finding.severity !== "error") {
        continue;
      }
      out.push({
        path: composePath(displayRoot(entry.context), finding.location),
        finding,
      });
    }
  }
  return out;
};

const failOnErrorFindings =
  (type: PublishLintArgs["type"]) =>
  (findings: ReadonlyArray<PublishLintFinding>): Effect.Effect<void, OperationRefused> => {
    if (findings.length === 0) {
      return Effect.void;
    }
    return Effect.fail(
      publishRefused({
        category: "validation",
        detail: renderPublishLintFailure(type, findings),
      }),
    );
  };

const renderPublishLintFailure = (
  type: PublishLintArgs["type"],
  findings: ReadonlyArray<PublishLintFinding>,
): string => {
  const noun = type === "mcp-server" ? "MCP extension" : type;
  const lines = findings.map(
    ({ path, finding }) => `- ${path} [${finding.ruleId}]: ${finding.message}`,
  );
  return [
    `Publish lint failed for ${noun} manifest with ${findings.length} error${findings.length === 1 ? "" : "s"}.`,
    ...lines,
  ].join("\n");
};
