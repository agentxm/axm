/** Named semantic witnesses for modes whose public spelling is shared or whose refusal matters. */
import { conditionExamples } from "./workspace-observation-conditions.js";
import type { NamedCase } from "./workspace-observation-direct.js";

const cli = (file: string, name: string): NamedCase => ({
  source: "apps/cli/src/cli-flags/" + file + ".test.ts",
  name,
});
const groups = new Map([
  ["hooks", "hook"],
  ["knowledge", "knowledge"],
  ["mcps", "mcp-server"],
  ["packs", "pack"],
  ["rules", "rule"],
  ["skills", "skill"],
  ["subagents", "subagent"],
]);
const posture = new Set(["replace-unrecorded", "discard-modified", "ignore-release-age"]);
export const dispatchWitness = (route: string, parameter: string): NamedCase | undefined => {
  const [group, verb] = route.split(" ");
  if (
    route === "publish" &&
    ["type", "exclude", "backfill", "visibility", "include-dependencies"].includes(parameter)
  )
    return cli(
      "workspace-data-dispatch",
      "delivers publication filters and selected update to their ordinary feature owners for pack",
    );
  if (posture.has(parameter))
    return cli("workspace-policy-dispatch", "dispatches each independent policy through " + route);
  if (["scope", "agent", "all"].includes(parameter))
    return cli(
      "workspace-selection-dispatch",
      "binds selected workspace and subjects through " + route,
    );
  const type = groups.get(group ?? "");
  if (
    type !== undefined &&
    ((verb === "update" && ["name", "source", "reinstall", "preview"].includes(parameter)) ||
      (verb === "publish" &&
        [
          "owner",
          "exclude",
          "registry",
          "visibility",
          "accept-warnings",
          "backfill",
          "preview",
          "include-dependencies",
        ].includes(parameter)))
  ) {
    return cli(
      "workspace-data-dispatch",
      "delivers publication filters and selected update to their ordinary feature owners for " +
        type,
    );
  }
  return undefined;
};
const e2e = (file: string, name: string): NamedCase => ({
  source: "apps/cli-e2e/src/" + file,
  name,
});
const hookCase = e2e(
  "workspace-hook-observations.e2e.test.ts",
  "selects Hook fixture, configuration and owned path through the installed commands",
);
const mcpInline = e2e(
  "workspace-mcp-observations.e2e.test.ts",
  "selects inline MCP transports and rejects an unsupported working directory even with warning acceptance",
);
const mcpPackage = e2e(
  "workspace-mcp-observations.e2e.test.ts",
  "uses distinct packaged MCP distributions and binding authorities for two local names",
);
const offlineCases = [
  e2e(
    "offline.e2e.test.ts",
    "compiled host offline local inventory succeeds and remote reads and login refuse without contacting the origin",
  ),
  e2e("offline.e2e.test.ts", "offline refuses Git helpers before their process starts"),
];
const knowledge = e2e(
  "knowledge.e2e.test.ts",
  "discovers versioned concepts through query, pagination, resolution, retrieval, and graph navigation",
);
const authSession = e2e(
  "workspace-auth-observations.e2e.test.ts",
  "reuses a pending login and replaces it only for explicit restart or established-session approval",
);
const authPage = e2e(
  "workspace-auth-observations.e2e.test.ts",
  "follows the returned token cursor and requests exactly the selected page",
);
const management = e2e(
  "workspace-registry-observations.e2e.test.ts",
  "applies lifecycle edits with the selected Registry revision and exact wire intent",
);
const versions = e2e(
  "workspace-registry-observations.e2e.test.ts",
  "yanks the acknowledged available versions in one collection request to the explicitly selected origin",
);
const authorFile = "workspace-authoring-observations.e2e.test.ts";
const authorCase = (group: string) =>
  e2e(
    authorFile,
    "establishes the author and selects exact or all " +
      group +
      " packages through root and typed commands",
  );
const standalone = e2e(
  "publish-existing-directory-without-setup.spec.ts",
  "previews, publishes, and installs without converting the creator source",
);
const packIncludes = e2e("packs.e2e.test.ts", "publishes dependencies and pack");
const verify = e2e(
  "verify-published-releases.e2e.test.ts",
  "verifies a saved publish result's admitted set against the expectations it records",
);
export const compiledWitness = (route: string, parameter: string) => {
  const [group, verb] = route.split(" ");
  if (
    ["agents add", "agents list", "agents remove"].includes(route) &&
    ["detected", "available", "accept-warnings"].includes(parameter)
  )
    return e2e(
      "workspace-agent-selection.e2e.test.ts",
      "filters agent detection independently and applies discovered membership through the public command",
    );
  if (
    groups.has(group ?? "") &&
    ((verb === "new" && ["owner", "title"].includes(parameter)) ||
      (verb === "install" && ["all", groups.get(group ?? "")].includes(parameter)))
  )
    return authorCase(group ?? "");
  if (route === "fork" && ["package", "enable"].includes(parameter))
    return e2e(
      authorFile,
      "forks only the selected package from an ambiguous directory and enables its projection",
    );
  if ((route === "mcps import" || route === "subagents import") && parameter === "enable") {
    const group = route.split(" ")[0];
    return e2e(
      "fork-import.e2e.test.ts",
      "publishes the native output only when " +
        group +
        " import explicitly enables the authored package",
    );
  }
  if (route === "skills import" && parameter === "enable")
    return e2e(authorFile, "enables the imported native Skill while preserving its original bytes");
  if (route === "skills install" && parameter === "bundled")
    return e2e(
      authorFile,
      "refuses bundled recovery over an authored official Skill and preserves its bytes",
    );
  if (
    route === "publish" &&
    ["path", "package-version", "include-path", "exclude-path"].includes(parameter)
  )
    return standalone;
  if (["publish", "packs publish"].includes(route) && parameter === "include-dependencies")
    return packIncludes;
  if (route === "share" && parameter === "ecosystem")
    return e2e(
      "share-existing-source.e2e.test.ts",
      "shares the selected ecosystem's metadata pinned to the tag at HEAD",
    );
  if (route === "skills handoff" && parameter === "lock")
    return e2e(
      "explicit-handoff-lock.e2e.test.ts",
      "hands off only the entry from the explicitly selected external lock",
    );
  if (route === "login" && ["yes", "new-account", "restart", "registry"].includes(parameter))
    return authSession;
  if (route === "token list" && ["limit", "cursor", "registry"].includes(parameter))
    return authPage;
  if (
    ["archive", "deprecate"].includes(route) &&
    ["reason", "replacement", "clear-replacement", "clear-message", "registry"].includes(parameter)
  )
    return management;
  if (route === "yank" && ["registry", "all-versions"].includes(parameter)) return versions;
  if (
    route.startsWith("hooks ") &&
    ["path", "strict", "fixture", "configuration"].includes(parameter)
  )
    return hookCase;
  if (
    route === "mcps add" &&
    [
      "arg",
      "command",
      "env",
      "url",
      "header",
      "header-env",
      "native-oauth",
      "connection",
      "transport",
      "accept-warnings",
      "cwd",
    ].includes(parameter)
  )
    return mcpInline;
  if (
    route === "mcps install" &&
    ["as", "mcp-server", "distribution", "bind", "bind-env", "native-oauth", "preview"].includes(
      parameter,
    )
  )
    return mcpPackage;
  if (
    route.startsWith("knowledge concepts ") &&
    ["cursor", "if-revision", "kind", "limit", "property"].includes(parameter)
  )
    return knowledge;
  if (route === "knowledge concepts get" && parameter === "raw")
    return e2e("knowledge.e2e.test.ts", "returns source-faithful concepts and validates queries");
  if (
    route.startsWith("knowledge concepts ") &&
    ["fuzzy", "depth", "include-index-backlinks"].includes(parameter)
  )
    return knowledge;
  if (
    ["skills", "subagents", "knowledge", "packs", "rules"].includes(group ?? "") &&
    ["show", "check"].includes(verb ?? "") &&
    ["strict", "checks", "path"].includes(parameter)
  )
    return e2e(
      "typed-workspace-paths.e2e.test.ts",
      group + " show and check resolve the selected manifest and refuse the missing path",
    );
  if (route === "check" && ["path", "type", "checks", "strict"].includes(parameter))
    return e2e(
      "typed-workspace-paths.e2e.test.ts",
      "root check resolves the selected rule path and reapplies an explicit type filter to the same native file",
    );
  if (route === "knowledge lint" && parameter === "path")
    return e2e(
      "knowledge.e2e.test.ts",
      "lints OKF resource paths, succeeding on warnings and failing on errors",
    );
  if (route === "verify" && ["integrity", "publish-result"].includes(parameter)) return verify;
  if (parameter === "offline") return offlineCases[0];
  return undefined;
};

const policySpec =
  "apps/cli/src/cli-flags/projection-overrides-reach-every-projecting-command.spec.ts";
const selectionSpec =
  "packages/core/workspace-features/src/publishing/selection/publication-selects-matching-authored-extensions.spec.ts";
const age = {
  source: "apps/cli/src/cli-flags/force-bypasses-only-named-policies.spec.ts",
  name: "--ignore-release-age does not lift the version constraint it does not name",
};
const selection = {
  source: selectionSpec,
  name: "skills publish: owner and type-relative exclusion",
};
const scoped = (name: string): NamedCase => ({
  source: "apps/cli-e2e/src/installed-state-stays-in-selected-scope.spec.ts",
  name,
});
const projectAndUser = (route: string) =>
  ["project", "user"].map((scope) =>
    scoped(
      scope +
        (route.startsWith("instructions ")
          ? " instruction commands use selected settings and actual aliases while preserving the other scope"
          : " agent commands use only the selected configuration without installed extensions"),
    ),
  );
const publishCase = (owner: string, name: string) => ({
  source: "packages/core/workspace-features/src/publishing/" + owner + ".spec.ts",
  name,
});

/** Material decisions that the named owner exercises independently of parser argument transport. */
export const decisionCases = (route: string, parameters: ReadonlyArray<string>, when: string) => {
  if (
    when ===
    "A planned whole-file projection path holds a differing file AXM has no record of writing."
  )
    return [
      "refuse an unrecorded file and name the same invocation with --replace-unrecorded",
      "replace an unrecorded file and record it when the command carries --replace-unrecorded",
    ].map((name) => ({ source: policySpec, name }));
  if (when.startsWith("A recorded projected file the request removes"))
    return [
      "withdraw an edited recorded file",
      "withdraw an edited recorded file with --discard-modified",
    ].map((name) => ({ source: policySpec, name }));
  if (
    when.includes("minimum-release-age gate") ||
    when.includes("subject to minimum release age") ||
    when.includes("release resolution subject to the age gate")
  )
    return [age];
  if (when.startsWith("Selecting the workspace for coding-agent membership"))
    return projectAndUser(route);
  if (when === "A type-specific publication command selects extensions.") return [selection];
  if (when.startsWith("The request concerns an older unpublished version"))
    return [
      publishCase(
        "preflight/older-unpublished-versions-require-backfill",
        "uses semantic version order after an out-of-order backfill and never overwrites",
      ),
      publishCase(
        "preflight/existing-versions-skip-before-preparation",
        "bare selection uploads exactly the versions the Registry lacks",
      ),
    ];
  if (when === "An applicable policy names this warning-acceptance switch.")
    return [
      publishCase(
        "source-state/requires-explicit-acceptance-for-non-head-source",
        "blocks apply without explicit warning acceptance",
      ),
      publishCase(
        "source-state/requires-explicit-acceptance-for-non-head-source",
        "publishes the differing archive after --accept-warnings",
      ),
    ];
  if (when.startsWith("Each selected extension; established visibility"))
    return [
      publishCase(
        "visibility/preserves-established-visibility",
        "reports new-extension visibility for authored selection",
      ),
      publishCase(
        "visibility/preserves-established-visibility",
        "preserves the first extension while establishing a second and skipping both releases",
      ),
    ];
  if (
    route === "mcps add" &&
    (when.startsWith("A valid supported inline definition") ||
      when.startsWith("The inline configuration has passed") ||
      when.startsWith("Only an applicable warning blocker"))
  )
    return [mcpInline];
  if (
    route === "mcps install" &&
    parameters.some((parameter) =>
      ["flag:as", "flag:bind", "flag:distribution"].includes(parameter),
    )
  )
    return [mcpPackage];
  if (
    route === "knowledge concepts query" &&
    (when.startsWith("The expression argument") || when.startsWith("--depth omitted"))
  )
    return [knowledge];
  if (when.startsWith("The invocation selects a configured Registry name"))
    return [
      {
        source: "apps/cli/src/settings-select-default-registry.spec.ts",
        name: "shares only the two settings documents across Registry decisions and observes edits on the next invocation",
      },
    ];
  if (when.startsWith("A configured Registry name or absolute HTTP(S) URL is supplied"))
    return [
      publishCase(
        "target/publication-uses-explicit-registry-target",
        "publishes to an explicit HTTP URL without a configured source",
      ),
    ];
  if (when.startsWith("The supplied source is a relative local filesystem path."))
    return [
      {
        source: "apps/cli-e2e/src/relative-paths-start-in-selected-directory.spec.ts",
        name: "uses the selected workspace for a relative lint path and a configured local source",
      },
    ];
  if (route === "yank" && when.startsWith("An exact version is selected"))
    return [
      versions,
      {
        source:
          "packages/core/workspace-features/src/publishing/yank/submits-the-requested-version-selection.spec.ts",
        name: "posts one exact version and its guidance before reporting one committed unit",
      },
    ];
  if (route === "deprecate" || route === "archive") return [management];
  if (when.startsWith("A source contains one or more hook packages")) return [authorCase("hooks")];
  if (
    when.startsWith("Supported locator/FQN") ||
    when.startsWith("An installable source is supplied") ||
    when.startsWith("An explicit source is supplied")
  )
    return [authorCase(route.split(" ")[0] ?? "")];
  if (
    route === "fork" &&
    [
      "Source contains a managed AXM package; native content uses the import routes.",
      "--package filters the source candidates.",
    ].includes(when)
  )
    return [
      e2e(
        authorFile,
        "forks only the selected package from an ambiguous directory and enables its projection",
      ),
    ];
  if (when.startsWith("The requested source is @agentxm/skills/axm."))
    return [
      e2e(
        authorFile,
        "refuses bundled recovery over an authored official Skill and preserves its bytes",
      ),
      {
        source:
          "packages/core/workspace-features/src/lifecycle/install/skills/bundled-recovery-rewrites-entry-and-retires-resolution.spec.ts",
        name: "rewrites the entry to bundled ownership, retires the Registry resolution, and keeps every other resolution",
      },
    ];
  if (when.startsWith("--path and --package-version")) return [standalone];
  if (when.includes("publication selects a Pack"))
    return [
      packIncludes,
      e2e("packs.e2e.test.ts", "blocks a pack when omitted dependencies are unavailable"),
    ];
  if (when.startsWith("--path is absent.") && route === "publish")
    return [
      { source: selectionSpec, name: "overlapping explicit selectors" },
      { source: selectionSpec, name: "unmatched owner filter" },
    ];
  if (
    when === "The extension argument is a bare local name and --type is absent." ||
    when === "The extension argument is a local name."
  )
    return [
      {
        source:
          "packages/core/workspace-features/src/inspection/view/explicit-type-selects-the-local-identity.spec.ts",
        name: "refuses an untyped local name even when exactly one installed identity matches",
      },
    ];
  if (
    route === "agents remove" &&
    when === "A removal plan actually contains the warning condition."
  )
    return [
      e2e(
        "workspace-agent-selection.e2e.test.ts",
        "filters agent detection independently and applies discovered membership through the public command",
      ),
    ];
  if (
    route === "agents add" &&
    when.startsWith("A request encounters a confirmable warning override")
  )
    return [
      e2e(
        "workspace-agent-selection.e2e.test.ts",
        "filters agent detection independently and applies discovered membership through the public command",
      ),
    ];
  if (route === "agents add" && when.startsWith("--detected is supplied"))
    return [
      e2e(
        "workspace-agent-selection.e2e.test.ts",
        "filters agent detection independently and applies discovered membership through the public command",
      ),
      {
        source: "apps/cli/src/root/agents/add.test.ts",
        name: "does not auto-add a detected retired agent",
      },
    ];
  if (when.startsWith("Configured-extension fields apply")) {
    const type = groups.get(route.split(" ")[0] ?? "");
    if (type !== undefined)
      return [
        {
          source:
            "packages/core/workspace-features/src/inspection/type-shows-report-source-and-version.spec.ts",
          name: "authored " + type,
        },
        {
          source: "apps/cli/src/root/shared/type-shows-report-missing-entries.spec.ts",
          name: type,
        },
      ];
  }
  if (route === "lint" && when === "Working-tree view.")
    return [
      {
        source:
          "packages/core/workspace-features/src/linting/run/fix-repairs-only-determined-state.spec.ts",
        name: "restores a missing instruction alias and leaves authoritative state unchanged",
      },
    ];
  if (route === "packs remove")
    return [
      {
        source:
          "packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-removes-only-selected-dependencies.spec.ts",
        name: "removes the entries matching @acme/skills/review",
      },
    ];
  if (when.startsWith("The selected source supplies native Skill or Subagent"))
    return [
      {
        source:
          "packages/core/workspace-features/src/authoring/native-imports-preserve-content-and-source.spec.ts",
        name:
          route === "skills import"
            ? "imports a skill with requested-over-disabled activation"
            : "imports a subagent with requested activation",
      },
    ];
  if (route === "visibility set")
    return [
      {
        source:
          "packages/core/workspace-features/src/publishing/visibility/set-uses-explicit-intent-and-observed-revision.spec.ts",
        name: "changed",
      },
    ];
  if (route === "visibility status")
    return [
      {
        source:
          "packages/core/workspace-features/src/publishing/visibility/status-reports-repository-intent-and-registry-evaluation.spec.ts",
        name: "manifest overrides workspace",
      },
    ];
  if (route === "visibility reconcile")
    return [
      {
        source:
          "packages/core/workspace-features/src/publishing/visibility/reconcile-applies-declared-repository-intent.spec.ts",
        name: "manifest intent carries its source fingerprint",
      },
    ];
  if (route === "update" && when.startsWith("The update stays within existing durable intent"))
    return [
      {
        source:
          "packages/core/workspace-features/src/lifecycle/update/advances-resolution-within-intent.spec.ts",
        name: "changes no workspace configuration and no unrelated extension",
      },
    ];
  if (route === "view" && when.startsWith("The extension argument is an FQN or a local name"))
    return [
      {
        source:
          "packages/core/workspace-features/src/inspection/view/explicit-type-selects-the-local-identity.spec.ts",
        name: "skill resolves to the identity configured for that type",
      },
    ];
  return conditionExamples[when] ?? [];
};
