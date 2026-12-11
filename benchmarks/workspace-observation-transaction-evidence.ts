import type { DirectPath, Criterion } from "./workspace-observation-direct.js";

const kernel = (relative: string) => "packages/core/workspace-kernel/src/" + relative;
const feature = (relative: string) => "packages/core/workspace-features/src/" + relative;
const kind = (relative: string) => "packages/core/extension-kinds/src/" + relative;
const checks = (source: string, name: string, ...proves: ReadonlyArray<Criterion>) => ({
  source,
  name,
  proves,
});
const all: ReadonlyArray<Criterion> = [
  "demand",
  "equivalence",
  "different-decisions",
  "repeat-cause",
  "correctness",
];
const currentRead = ["demand", "equivalence", "different-decisions"] as const;
const laterRead = ["repeat-cause", "correctness"] as const;
const types = ["hooks", "knowledge", "mcps", "packs", "rules", "skills", "subagents"];
const installs = [
  "install",
  "update",
  ...types.flatMap((type) => [type + " install", type + " update"]),
];
const lifecycle = [
  ...installs,
  "uninstall",
  "enable",
  "disable",
  "sync",
  "migrate",
  "demote",
  "packs unpack",
  ...types.flatMap((type) => [type + " enable", type + " disable", type + " uninstall"]),
];
const authors = [
  ...types.map((type) => type + " new"),
  "fork",
  "adopt",
  "skills import",
  "subagents import",
  "hooks import",
  "mcps import",
];
const publish = ["publish", ...types.map((type) => type + " publish")];
const resolver = kernel("planning/plan/resolve-plan.test.ts");
const child = kernel("planning/plan/composite-child-plan.test.ts");
const eligibility = kernel("planning/plan/rechecks-registry-exposure.spec.ts");
const direct = kernel("workspace-state/workspace/transaction.test.ts");
const freshTransaction = checks(
  direct,
  "a direct transaction checks live preconditions and postconditions under one admission, sharing repeated readbacks",
  ...all,
);
const sourceCatalog = checks(
  kernel("sources/workspace-catalog-live.test.ts"),
  "source lookup, the desired graph and recorded projection reads use the selected operation's documents",
  ...all,
);
const packagePreflight = checks(
  feature("authoring/native-projection.test.ts"),
  "source resolution and native authoring preflight share one package body and see a later source change",
  ...all,
);
const nativeRefusal = feature(
  "authoring/refuses-incompatible-native-readers-before-source-publication.spec.ts",
);
const membership = feature("configuration/membership/atomic-membership.test.ts");
const publication = feature("publishing/publish/publication-work.test.ts");
const visibility = feature("publishing/visibility/visibility-intent-capture.test.ts");
const explicitVisibility = feature(
  "publishing/visibility/set-uses-explicit-intent-and-observed-revision.spec.ts",
);

export const transactionPaths: ReadonlyArray<DirectPath> = [
  {
    id: "configured-source-and-logical-documents",
    routes: installs,
    production: [
      kernel("sources/workspace-catalog-live.ts"),
      kernel("workspace-state/workspace/adapters/filesystem/documents.ts"),
      kernel("workspace-state/workspace/desired-state-reader.ts"),
    ],
    facts:
      "A Registry alias, its hosts, a desired graph and recorded native rows consume the same workspace documents. Nested providers can retain their bound ports.",
    freshness:
      "Each selected scope and filesystem gets its own observations. A writer reads live after mutex admission. Pending resolutions retain logical precedence.",
    work: "Concurrent source selection, lookup of allowed hosts, desired graph and recorded rows read each changed document once. The actual source merger executes once per selected decision. The next call sees a replacement, and a writer preserves an external settings edit.",
    cases: [
      checks(
        feature("lifecycle/update/mcp-connections/shared-source-update-is-closure-wide.spec.ts"),
        "projects shared MCP names using membership read after the declaration publishes",
        "different-decisions",
        "repeat-cause",
        "correctness",
      ),

      ...["workspace", "targeted"].map((scope) =>
        checks(
          feature("lifecycle/update/mcp-connections/shared-source-update-is-closure-wide.spec.ts"),
          `restores a failed MCP publication and preserves other units during a ${scope} update`,
          "different-decisions",
          "repeat-cause",
          "correctness",
        ),
      ),

      sourceCatalog,
      checks(
        feature(
          "lifecycle/install/mcp-connections/local-connection-names-share-source-resolution.spec.ts",
        ),
        "MCP source and supplied-manifest consumers parse the same admitted text once and distinguish a replacement",
        ...all,
      ),
      checks(
        feature(
          "lifecycle/install/mcp-connections/local-connection-names-share-source-resolution.spec.ts",
        ),
        "inspecting a Registry MCP package preserves the workspace observations used by placement and later consumers",
        ...all,
      ),
    ],
  },
  {
    id: "setup-selected-scope",
    routes: ["setup", "skills install"],
    production: [
      feature("configuration/setup/setup-workspace.ts"),
      feature("configuration/setup/initialization.ts"),
      kind("skills/lifecycle/install/bundled.ts"),
    ],
    facts:
      "First-use absence and selection apply to the actual settings address. Setup planning and its report consume the same selected documents and directories.",
    freshness:
      "Another root or a later request must read its own state. Confirmation separates planning from live seed and lock validation.",
    work: "Native presence probes and physical document and directory reads stay flat for concurrent consumers. Changing settings, supplying a different workspace, and externally replacing a seed or lock produce distinct guarded outcomes.",
    cases: [
      checks(
        feature("lifecycle/install/bundled-skill-readiness.test.ts"),
        "bundled readiness and placement consumers share native inspection and detect a later ownership conflict",
        ...all,
      ),
      checks(
        feature("lifecycle/install/bundled-skill-readiness.test.ts"),
        "refuses at install an unowned artifact that appeared after planning",
        ...laterRead,
      ),
      checks(
        feature("configuration/setup/bootstrap-workspace.test.ts"),
        "setup decisions and reporting share selected documents and directories until the next operation",
        ...all,
      ),
      checks(
        feature("configuration/setup/bootstrap-workspace.test.ts"),
        "a setup candidate cannot use another workspace's documents or mutation scope",
        ...laterRead,
      ),
      checks(
        feature("configuration/setup/bootstrap-workspace.test.ts"),
        "preapproved setup rechecks a lockfile changed while presenting the plan",
        ...laterRead,
      ),
      checks(
        feature("configuration/setup/bootstrap-workspace.test.ts"),
        "refuses a lockfile version changed during approval before writing",
        ...laterRead,
      ),
      checks(
        feature("configuration/setup/bootstrap-workspace.test.ts"),
        "refuses a seed changed during approval without deleting the user's new content",
        ...laterRead,
      ),
      checks(
        feature("configuration/setup/setup-workspace.test.ts"),
        "reuses first-use absence for an unattended refusal and checks a later request anew",
        ...all,
      ),
      checks(
        feature("configuration/setup/setup-workspace.test.ts"),
        "finds existing settings when the absence was observed at another path",
        "different-decisions",
        "correctness",
      ),
    ],
  },
  {
    id: "git-package-and-confirmation-scope",
    routes: [...installs, "fork", "skills handoff"],
    production: [
      kernel("sources/shared-acquisitions.ts"),
      kernel("sources/providers/git.ts"),
      kernel("sources/git/operations.ts"),
    ],
    facts:
      "Filtered Git listings select from a prepared checkout; the confirmed caller continues to own the resource after its observation phase closes.",
    freshness:
      "A moved branch changes the following decision. Failed or interrupted owners release acquisition and let a waiting caller retry independently.",
    work: "Trace2 records one clone and one lookup each for commit and tree; the file port records one manifest read. An interrupted or failed attempt cannot delete its successful waiter's scratch directory before confirmation.",
    cases: [
      checks(
        feature("lifecycle/install/git-discovery.test.ts"),
        "reads the accepted workspace only for an acquisition at its canonical component path",
        ...currentRead,
        ...laterRead,
      ),
      checks(
        feature("lifecycle/install/locator-probe-sharing.test.ts"),
        "two locator projections reopen the source and parse only new manifest bytes",
        ...currentRead,
        ...laterRead,
      ),
      checks(
        feature("lifecycle/install/locator-probe-sharing.test.ts"),
        "verifies a retained package afresh on the next selection",
        ...laterRead,
      ),
      checks(
        feature("lifecycle/install/git-discovery.test.ts"),
        "ordinary concurrent Git consumers share the checkout, manifest and Git object probes until a new decision",
        ...all,
      ),
      checks(
        kernel("sources/shared-acquisitions.test.ts"),
        "a successful retry keeps its scratch file through confirmation after the preparation scope ends",
        "repeat-cause",
        "correctness",
      ),
    ],
  },
  {
    id: "hook-execution-and-receipt",
    routes: ["hooks test", "hooks enable"],
    production: [
      feature("authoring/hooks/test-hook.ts"),
      kind("hooks/fixture-evidence.ts"),
      kind("hooks/manager.ts"),
    ],
    facts:
      "Reading a Hook twice in a query uses one manifest. Running the user's child process requires an independent admission fingerprint and completion fingerprint.",
    freshness:
      "The real child may edit even its own manifest. The changed-content result suppresses the receipt. The Hook manager compares historical receipts with the selected package, configuration and scope.",
    work: "The port counts one query read, one admitted manifest read and one post-execution read. Verify the real edited bytes and absent receipt, or the exact package hash for success.",
    cases: [
      checks(
        feature("authoring/hooks/test-hook.test.ts"),
        "equivalent Hook configuration hashes one byte stream and an edited value hashes a new stream",
        ...all,
      ),
      checks(
        feature("authoring/hooks/executes-declared-fixtures.spec.ts"),
        "includes historical and stale fixture evidence in shared configured-agent outcomes",
        ...laterRead,
      ),
      checks(
        feature("authoring/hooks/executes-declared-fixtures.spec.ts"),
        "distinguishes matching historical receipts, stale inputs, and invalid evidence",
        ...laterRead,
      ),
      checks(
        feature("authoring/hooks/test-hook.test.ts"),
        "refuses a run whose hook rewrites its manifest",
        ...all,
      ),
      checks(
        feature("authoring/hooks/test-hook.test.ts"),
        "records the package's own content hash for a manifest with a byte-order mark",
        "correctness",
      ),
    ],
  },
  {
    id: "share-tagged-git-and-workspace",
    routes: ["share"],
    production: [feature("sharing/share-workspace.ts"), kernel("sources/package-discovery.ts")],
    facts:
      "Two metadata renderers consume the checkout's distributable package identities, origin and exact tag. Git transport availability has its own identity.",
    freshness:
      "Changing the local tag changes a subsequent share. An uninitialized source can be shared without creating workspace state.",
    work: "Native Git Trace2 records each origin, tag and availability command once before a second renderer. Count the exact manifest decode, compare both renderers' output, change the tag and observe new commands and version.",
    cases: [
      checks(
        feature("sharing/share-workspace.spec.ts"),
        "two metadata renderers share the selected repository facts and a new query sees its new tag",
        ...all,
      ),
      checks(
        feature("sharing/share-workspace.spec.ts"),
        "refuses a repository without origin and writes nothing",
        "demand",
        "correctness",
      ),
      checks(
        "apps/cli-e2e/src/share-existing-source.e2e.test.ts",
        "shares the selected ecosystem's metadata pinned to the tag at HEAD",
        "different-decisions",
        "correctness",
      ),
    ],
  },
  {
    id: "candidate-and-composite-seals",
    routes: [
      ...lifecycle,
      ...authors,
      "version",
      "skills handoff",
      "packs add",
      "packs remove",
      ...publish,
    ],
    production: [
      kernel("planning/plan/prepare-candidate.ts"),
      kernel("planning/plan/execution-candidate.ts"),
      kernel("planning/plan/resolve-plan.ts"),
    ],
    facts:
      "Direct candidate preparation and composite children use the same planner. A child with materials or external review has a distinct physical witness.",
    freshness:
      "Preview preserves the prepared candidate. Under the lock only a declared overlapping material can share the domain freshness read. A separate gate requires revalidation.",
    work: "A second sibling request adds no native byte read until an independent child seal intervenes. The gate fixture edits a material and counts reads and executed units.",
    cases: [
      checks(
        resolver,
        "preview uses sealed membership and apply reads its admitted settings once",
        ...currentRead,
        ...laterRead,
      ),
      ...["native", "unversioned", "substituted"].map((port) =>
        checks(
          resolver,
          `independently settled units confirm the held candidate documents through the ${port} port`,
          ...currentRead,
          ...laterRead,
        ),
      ),
      checks(
        resolver,
        "fingerprints nested link text and executable modes without following cycles",
        ...currentRead,
        ...laterRead,
      ),
      checks(
        resolver,
        "refuses a replaced link or unreadable entry without opening the replacement",
        "correctness",
      ),
      checks(
        resolver,
        "overlapping material entries keep their framed candidate digest with one read per source",
        ...currentRead,
        ...laterRead,
      ),
      checks(
        child,
        "ordinary child selection keeps sibling observations and the parent alone seals its files (material: false)",
        ...currentRead,
        "correctness",
      ),
      checks(
        child,
        "ordinary child selection keeps sibling observations and the parent alone seals its files (material: true)",
        ...laterRead,
      ),
      checks(
        child,
        "keep both seals around an external execution review (edit during review: true)",
        ...laterRead,
      ),
      checks(resolver, "seals the observed plan input and refuses an edit before sealing", ...all),
      checks(
        resolver,
        "seals the observed plan input and refuses an edit inside the independent gate",
        ...all,
      ),
      checks(
        resolver,
        "a disabled-only postcondition needs no current desired graph",
        "demand",
        "correctness",
      ),
    ],
  },
  {
    id: "admitted-direct-and-closure-writes",
    routes: [
      ...lifecycle,
      ...authors,
      "agents add",
      "agents remove",
      "skills handoff",
      "hooks configure",
      "hooks export",
      "instructions adopt",
      "instructions enable",
      "instructions disable",
      "mcps add",
      "mcps adopt",
      "packs add",
      "packs remove",
      "version",
      "lint",
    ],
    production: [
      kernel("workspace-state/workspace/transaction.ts"),
      kernel("settlement/transaction.ts"),
      kernel("reconciliation/closure.ts"),
    ],
    facts:
      "Both direct features and plan units enter this executor. A writer's live base, durable rollback image, admission condition and postcondition have distinct owners.",
    freshness:
      "Each guard and postcondition runs inside the held transition with fresh workspace authority. Nested semantic closures retain the correct original and settled siblings.",
    work: "The raw file port records the five values seen across preparation, rollback snapshot, admitted guard, postcondition and retired caller. Concurrent reads in each guard share the same value.",
    cases: [
      ...[true, false].map((declare) =>
        checks(
          kernel("reconciliation/extensions/install-preflight-shares-documents.test.ts"),
          `Hook installation commits its selected preferences in one settings edit, direct declaration: ${declare}`,
          "demand",
          "correctness",
        ),
      ),
      ...["axm.json", "axm.lock"].map((document) =>
        checks(
          kernel("workspace-state/desired/document-round-trip.test.ts"),
          `document receipt publication refuses an equal-byte replacement after journal readback: ${document}`,
          "repeat-cause",
          "correctness",
        ),
      ),
      ...["replace file", "replace parent", "edit bytes"].map((change) =>
        checks(
          kernel("workspace-state/desired/document-round-trip.test.ts"),
          `settings refuses a competing change during structural receipt selection: ${change}`,
          "repeat-cause",
          "correctness",
        ),
      ),
      checks(
        kernel("workspace-state/desired/settings/publication-interference.test.ts"),
        "the existing rollback claim refuses a settings replacement after the writer read its patch base",
        "repeat-cause",
        "correctness",
      ),
      ...[true, false].map((replaced) =>
        checks(
          kernel("workspace-state/workspace/adapters/filesystem/document-grammar.test.ts"),
          `accepted package batches select current lock contents after rollback protection, replaced: ${replaced}`,
          ...all,
        ),
      ),
      ...["unchanged", "replaced", "linked"].map((state) =>
        checks(
          kernel("settlement/publication-verification.test.ts"),
          `post-publication verification resolves the parent then checks one current entry: ${state}`,
          ...all,
        ),
      ),
      ...[true, false].map((dryRun) =>
        checks(
          kernel("agent-adapters/hooks/native-config.test.ts"),
          `each Hook source checks overlap without reopening the admitted native target in dry run ${dryRun}`,
          "demand",
          "equivalence",
          "correctness",
        ),
      ),
      checks(
        kernel("agent-adapters/mcps/config-writer.test.ts"),
        "a grouped MCP withdrawal checks an identical declaration once and rejects a different authority or redirected alias",
        ...all,
      ),
      checks(
        kernel("agent-adapters/mcps/sync-prepared-inputs.test.ts"),
        "a prepared withdrawal admits its primary declaration once before reading it",
        "demand",
        "equivalence",
      ),
      checks(
        kernel("agent-adapters/mcps/sync-prepared-inputs.test.ts"),
        "a route retargeted after the first dry run is refused for the second",
        "different-decisions",
        "repeat-cause",
        "correctness",
      ),
      ...[false, true].map((changed) =>
        checks(
          kernel("projection/native-insertions-retire-only-proven-containers.spec.ts"),
          `capturing an insertion inspects the container after reading its bytes if a nested workspace appears: ${changed}`,
          ...laterRead,
        ),
      ),
      ...["present", "displaced", "redirected", "appeared", "new workspace marker"].map((state) =>
        checks(
          kernel("projection/native-insertions-retire-only-proven-containers.spec.ts"),
          `a file publication checks its selected target after journaling under the writer lock: ${state}`,
          ...laterRead,
        ),
      ),
      checks(
        kernel("projection/native-managed-region.test.ts"),
        "renders from the changed region base after a read-only preview and exclusive admission",
        ...laterRead,
      ),
      checks(
        kernel("settlement/path-state.test.ts"),
        "restoration compares typed trees and both byte sources without hashing or accepting unreadable descendants",
        ...all,
      ),
      ...[false, true].map((edited) =>
        checks(
          kernel("settlement/publication-verification.test.ts"),
          "staged restoration verifies the current backup before publication with a donor edit " +
            edited,
          ...all,
        ),
      ),
      ...[false, true].map((edited) =>
        checks(
          kernel("settlement/publication-verification.test.ts"),
          "rollback reads an intact preimage once and preserves an earlier foreign edit " + edited,
          ...all,
        ),
      ),
      checks(
        kernel("locations/container-receipts-require-continuous-identity.spec.ts"),
        "verifying an admitted ordinary root rechecks the live leaf and refuses a redirected root",
        ...all,
      ),
      ...["axm.json", ".axm", "redirect"].map((change) =>
        checks(
          kernel("settlement/runtime-directories.test.ts"),
          "a child nomination rechecks a foreign ancestor changed while its new parent was journaled: " +
            change,
          ...all,
        ),
      ),
      ...["unchanged", "replaced-parent", "redirected-parent", "new-workspace-marker"].map(
        (scenario) =>
          checks(
            kernel("projection/native-insertions-retire-only-proven-containers.spec.ts"),
            "bulk recording verifies every created directory but reads the shared native ancestor once: " +
              scenario,
            ...all,
          ),
      ),
      ...[false, true].map((changed) =>
        checks(
          kernel("settlement/publication-verification.test.ts"),
          "rollback independently verifies the selected regular file after restoration with replacement " +
            changed,
          ...all,
        ),
      ),
      ...["live names", "stale names"].map((mode) =>
        checks(
          kernel("workspace-state/workspace/create-symlink.test.ts"),
          "selected link publication after a case-only rename uses " +
            mode +
            " at its native grant",
          ...all,
        ),
      ),
      ...["same-byte child replacement", "corrupted backup"].map((change) =>
        checks(
          kernel("settlement/transaction.test.ts"),
          "rollback independently detects a " + change + " after returning the directory by rename",
          ...all,
        ),
      ),
      checks(
        kernel("settlement/transaction.test.ts"),
        "recording a nested publication reads its ancestors without opening an unrelated sibling",
        ...all,
      ),
      ...["missing", "replaced", "linked"].map((mode) =>
        checks(
          kernel("settlement/receipt-store.test.ts"),
          `the receipt reader checks the live leaf after its native file grant: ${mode}`,
          ...laterRead,
        ),
      ),
      ...["same entry", "other port", "other entry"].map((mode) =>
        checks(
          kernel("settlement/receipt-store.test.ts"),
          `receipt retirement rechecks its selected entry after the native claim: ${mode}`,
          ...all,
        ),
      ),
      ...[false, true].flatMap((transactional) =>
        ["unchanged", "replaced store", "replaced directory", "after admission"].map((mode) =>
          checks(
            kernel("settlement/receipt-store.test.ts"),
            `receipt retirement preserves the selected entries with transaction ${transactional}: ${mode}`,
            "different-decisions",
            "repeat-cause",
            "correctness",
          ),
        ),
      ),
      ...[false, true].map((replay) =>
        checks(
          kernel("settlement/runtime-directories.test.ts"),
          `an exclusive child keeps the selected workspace root, replay the previous root identity: ${replay}`,
          "different-decisions",
          "correctness",
          "repeat-cause",
        ),
      ),
      ...["unchanged", "replaced parent", "competing workspace", "competing leaf"].map((mode) =>
        checks(
          kernel("settlement/runtime-directories.test.ts"),
          `exclusive directory creation checks the physical parent after reading its workspace marker: ${mode}`,
          "different-decisions",
          "correctness",
          "repeat-cause",
        ),
      ),
      ...["ordinary", "redirected parent"].map((mode) =>
        checks(
          kernel("settlement/receipt-store.test.ts"),
          `the receipt store uses its selected publication path and admits the actual journal target: ${mode}`,
          ...all,
        ),
      ),
      ...[
        "existing",
        "missing",
        "verified parent",
        "verified parent moved before publication",
        "moved before publication",
        "existing store moved after its locked read",
      ].map((mode) =>
        checks(
          kernel("settlement/receipt-store.test.ts"),
          `the receipt writer creates only the admitted parent and refuses a later disappearance: ${mode}`,
          ...all,
        ),
      ),
      ...[
        "unchanged",
        "replaced before admission",
        "moved under a new root",
        "foreign marker",
        "late marker",
        "late replacement",
        "late sibling replacement",
        "marker during directory check",
      ].map((mode) =>
        checks(
          kernel("settlement/receipt-store.test.ts"),
          `a receipt writer refuses foreign workspaces and retires only the original directories: ${mode}`,
          "different-decisions",
          "correctness",
          "repeat-cause",
        ),
      ),
      ...[false, true].flatMap((changed) => [
        checks(
          kernel("projection/native-insertions-retire-only-proven-containers.spec.ts"),
          `a protected file selects its missing parent once and preserves foreign children on rollback: ${changed}`,
          ...all,
        ),
        checks(
          kernel("projection/native-insertions-retire-only-proven-containers.spec.ts"),
          `a present insertion uses its existing file identity and detects the same file in a replacement parent: ${changed}`,
          ...all,
        ),
      ]),
      ...[
        "unchanged",
        "child replaced",
        "parent replaced after selection",
        "parent redirected",
      ].map((mode) =>
        checks(
          kernel("locations/container-receipts-require-continuous-identity.spec.ts"),
          `runtime receipt admission checks a current ancestor against its verified descendant: ${mode}`,
          ...all,
        ),
      ),
      ...["unchanged", "foreign child", "replacement"].map((mode) =>
        checks(
          kernel("settlement/transaction.test.ts"),
          `an exclusive directory publication preserves concurrent state during rollback: ${mode}`,
          ...laterRead,
        ),
      ),
      ...["current", "retargeted", "foreign port", "after mkdir"].map((mode) =>
        checks(
          kernel("settlement/transaction.test.ts"),
          `the native directory journal confirms its selected entry before and after mkdir: ${mode}`,
          ...all,
        ),
      ),
      ...["initial", "repeated"].map((claim) =>
        checks(
          kernel("settlement/transaction.test.ts"),
          "the " +
            claim +
            " rollback claim inspects a native link substituted after admitting an ordinary file without opening its referent",
          ...all,
        ),
      ),
      checks(
        kernel("locations/container-receipts-require-continuous-identity.spec.ts"),
        "lease acquisition and its units decode one confirmed receipt and observe replacement and release",
        ...all,
      ),
      checks(
        direct,
        "admitted queries confirm the workspace root listing, see new names and reject an unrelated port",
        ...all,
      ),
      checks(
        direct,
        "after lockfile publication the final verifier reads an externally replaced settings file once",
        ...laterRead,
      ),
      ...[false, true].map((replaced) =>
        checks(
          kernel("settlement/selected-document-preimages.test.ts"),
          "a locked projection receipt and its journal share the original store and retain a replacement " +
            replaced,
          ...all,
        ),
      ),
      checks(
        kernel("projection/agent-output-observation.test.ts"),
        "selected Subagent inventory skips a proven missing container and finds a later native entry",
        ...all,
      ),
      ...["absent", "symlink"].map((kind) =>
        checks(
          kernel("settlement/publication-verification.test.ts"),
          "an unchanged " +
            kind +
            " entry survives a failed transaction without another restoration action",
          ...laterRead,
        ),
      ),
      ...["axm.json", "axm.lock", "user settings", "installed manifest"].map((document) =>
        checks(
          feature("sync/postconditions-share-observation.test.ts"),
          "a restore verifies a competing " +
            document +
            " edit after an unchanged accepted row and retained native link",
          ...laterRead,
        ),
      ),
      checks(
        kernel("settlement/selected-document-preimages.test.ts"),
        "a locked native text reader and its binary rollback claim confirm one file and preserve a foreign replacement",
        ...all,
      ),
      ...[false, true].map((edit) =>
        checks(
          kernel("settlement/retirement.test.ts"),
          `quarantine cleanup reads the renamed member and hashes only changed bytes: ${edit}`,
          ...all,
        ),
      ),
      ...["unchanged", "replaced", "large"].map((condition) =>
        checks(
          kernel("settlement/retirement.test.ts"),
          "the quarantine rechecks the actual file and shares its preimage hash for " +
            condition +
            " bytes",
          ...all,
        ),
      ),
      checks(
        kernel("locations/container-receipts.test.ts"),
        "a locked receipt rechecks the ordinary leaf and resolves changed, foreign-port and unadmitted entries independently",
        ...all,
      ),
      checks(
        kernel("locations/container-receipts.test.ts"),
        "a missing receipt lookup distinguishes a missing directory, a dangling parent and a constrained redirected spelling",
        ...laterRead,
      ),
      ...["axm.json", "axm.lock"].map((document) =>
        checks(
          feature("sync/postconditions-share-observation.test.ts"),
          `Skill source selection refuses a competing ${document} edit after its closure captured both rollback preimages`,
          ...laterRead,
        ),
      ),
      checks(
        kernel("settlement/selected-document-preimages.test.ts"),
        "an insertion receipt reuses only the admitted preimage with identical UTF-8 bytes and physical source",
        ...all,
      ),
      checks(
        kernel("projection/generation.test.ts"),
        "the projection row uses the published SHA only for the same file, bytes and port",
        ...all,
      ),
      checks(
        kernel("settlement/selected-document-preimages.test.ts"),
        "the receipt and a new rollback claim reuse the verified publication digest only for the same observed bytes",
        ...all,
      ),
      checks(
        kernel("settlement/selected-document-preimages.test.ts"),
        "an unversioned document port observes and copies the real rollback target for each unit",
        ...all,
      ),
      ...["in place", "by rename"].map((edit) =>
        checks(
          kernel("settlement/selected-document-preimages.test.ts"),
          "each closure keeps an independent rollback copy and a same-length edit " +
            edit +
            " is recaptured",
          ...all,
        ),
      ),
      ...["replacement", "interruption"].map((event) =>
        checks(
          kernel("settlement/selected-document-preimages.test.ts"),
          "an incomplete rollback capture preserves the selected file and releases its new backup on " +
            event,
          ...laterRead,
        ),
      ),
      checks(
        kernel("settlement/boundary-claims.test.ts"),
        "checks a repeated claim without publishing the same table and detects lost ownership",
        ...laterRead,
      ),
      checks(
        kernel("settlement/transaction.test.ts"),
        "rechecks a held target after claiming it and refuses a newly nested workspace",
        ...laterRead,
      ),
      checks(
        kernel("settlement/path-state.test.ts"),
        "selects a preimage from one native entry status and only reads a link spelling for a link",
        ...laterRead,
      ),
      checks(
        kernel("settlement/path-state.test.ts"),
        "one physical route resolves ordinary ancestor spellings and observes redirected or replaced parents afresh",
        ...all,
      ),
      checks(
        kernel("settlement/transaction.test.ts"),
        "separate journal targets capture the current parent route and roll back only the later directory",
        ...all,
      ),
      checks(
        kernel("settlement/transaction.test.ts"),
        "refuses replacement of the protected entry while its rollback preimage is being selected",
        ...laterRead,
      ),
      checks(
        kernel("locations/native-authority-roots.test.ts"),
        "checks the one parent of a missing root once per admission and rejects a replacement",
        ...laterRead,
      ),
      checks(
        kernel("locations/native-authority-roots.test.ts"),
        "a missing target and its admitted root use one native root identity and spelling and reject a replacement",
        ...all,
      ),
      checks(
        kernel("workspace-state/workspace/location.test.ts"),
        "the selected working directory supplies its spelling only to the same root and filesystem authority",
        ...laterRead,
      ),
      ...[
        "unchanged",
        "different port",
        "different root",
        "redirected leaf",
        "changed file link count",
        "replaced parent",
      ].map((mode) =>
        checks(
          kernel("locations/native-authority-roots.test.ts"),
          `a locked ordinary file confirms its admitted root and entry with current no-follow statuses: ${mode}`,
          ...all,
        ),
      ),
      checks(
        kernel("locations/native-authority-roots.test.ts"),
        "the selected ordinary root supplies its observed identity once per admission and rejects a replacement",
        ...all,
      ),
      ...["workspace", "external", "foreign port", "redirected alias", "replaced root"].map(
        (mode) =>
          checks(
            kernel("locations/native-authority-roots.test.ts"),
            `receipt capture uses the current admitted leaf once and enforces bounded root and alias ownership: ${mode}`,
            ...all,
          ),
      ),
      ...[false, true].map((changed) =>
        checks(
          kernel("settlement/selected-document-preimages.test.ts"),
          `an MCP writer checks the locked native bytes against the first journal copy after an intervening edit ${changed}`,
          ...all,
        ),
      ),
      ...["standalone", "journaled"].map((mode) =>
        checks(
          kernel("settlement/settlement-protects-physical-boundaries-once.spec.ts"),
          `copied-directory withdrawal preserves a foreign child created after the empty listing: ${mode}`,
          ...laterRead,
        ),
      ),
      checks(
        kernel("settlement/retirement.test.ts"),
        "quarantining a selected link refuses a same-spelling replacement after its original entry was admitted",
        ...laterRead,
      ),
      checks(
        kernel("settlement/retirement.test.ts"),
        "reselects the native retirement link after creating its quarantine and preserves a replacement",
        ...laterRead,
      ),
      checks(
        kernel("projection/native-insertion-receipts.test.ts"),
        "refuses a capture whose baseline disagrees with disk or whose leaf dangles",
        ...laterRead,
      ),
      checks(
        kernel("projection/native-insertions-retire-only-proven-containers.spec.ts"),
        "refuses receipt creation after an identical-byte replacement during a write",
        ...laterRead,
      ),
      checks(
        kernel("settlement/retirement.test.ts"),
        "refuses a same-kind edit before the rename",
        ...laterRead,
      ),
      checks(
        kernel("agent-adapters/mcps/sync-prepared-inputs.test.ts"),
        "consumer readback refuses a config changed after its native writer releases the lock",
        ...laterRead,
      ),
      checks(
        kernel("projection/native-managed-region.test.ts"),
        "preserves a competing managed-region edit before publication is recorded",
        ...laterRead,
      ),
      checks(
        kernel("projection/native-managed-region.test.ts"),
        "preserves a competing managed-region edit after the insertion receipt",
        ...laterRead,
      ),
      ...[false, true].map((replaced) =>
        checks(
          kernel("workspace-state/workspace/transaction.test.ts"),
          "nested verification confirms the current canonical manifest with replacement " +
            replaced,
          ...all,
        ),
      ),
      checks(
        kernel("settlement/publication-verification.test.ts"),
        "changed regular tree bytes serve rollback and the footprint with one preimage and one readback",
        ...all,
      ),
      ...["uninstalled", "earlier version"].map((prior) =>
        checks(
          kernel("materialization/acquire-canonical.test.ts"),
          `a prepared Registry publication recovers once and a failed acquisition restores the interrupted tree: ${prior}`,
          ...all,
        ),
      ),
      checks(
        kind("skills/materialization.test.ts"),
        "Skill destinations inspect the same active authority root once and reopen a replaced root before the next placement",
        ...all,
      ),
      checks(
        kind("skills/materialization.test.ts"),
        "a direct Skill writer refuses a workspace marker introduced while reading the selected canonical source",
        ...laterRead,
      ),
      ...["absent", "occupied"].map((entry) =>
        checks(
          kind("skills/materialization.test.ts"),
          `a direct writer refuses a marker introduced while selecting the source of an ${entry} Skill`,
          ...laterRead,
        ),
      ),
      checks(
        kind("skills/materialization.test.ts"),
        "an existing Skill directory still requires the configured writer to grant the target",
        ...laterRead,
      ),
      ...["receipt", "sibling"].map((boundary) =>
        checks(
          kernel("acquisition/canonical-parent-receipts.test.ts"),
          "a replaced canonical parent withholds authority from the next " + boundary,
          ...laterRead,
        ),
      ),
      ...["fresh", "replacement", "failed replacement"].map((mode) =>
        checks(
          kernel("acquisition/canonical-directory.test.ts"),
          `journals and mutates a canonical backup only when swapping an existing package: ${mode}`,
          ...all,
        ),
      ),
      checks(
        kernel("resolution/axm-skill-candidate.test.ts"),
        "only official compatibility or an explicit body consumer opens SKILL.md",
        ...all,
      ),
      checks(
        kernel("acquisition/copy-directory-observation.test.ts"),
        "the admitted copy selects current directory members, file sizes and link targets after scratch measurement",
        ...all,
      ),
      checks(
        kernel("acquisition/canonical-directory.test.ts"),
        "a self-copy validates its current canonical bytes from the single integrity walk",
        ...all,
      ),
      ...[false, true].map((changed) =>
        checks(
          "packages/core/extension-kinds/src/skills/react-router-portable-install.test.ts",
          "external Skill acquisition validates the streamed bytes before publication with a changed manifest " +
            changed,
          ...all,
        ),
      ),
      checks(
        kind("skills/react-router-portable-install.test.ts"),
        "preserves the full portable tree under its source-qualified canonical path",
        ...laterRead,
      ),
      checks(
        kernel("acquisition/canonical-directory.test.ts"),
        "staged validation and integrity share each requested file and retain the validator's refusal on a malformed tree",
        ...all,
      ),
      checks(
        feature("lifecycle/uninstall/skill-withdrawal-observations.test.ts"),
        "shares admitted Skill declaration and ownership with withdrawal, then reads the removed declaration for verification",
        ...all,
      ),
      freshTransaction,
      checks(
        feature("configuration/hooks/configure-hook.test.ts"),
        "refuses workspace package content edited under the lock through the locked content recheck",
        ...laterRead,
      ),
      checks(
        feature("configuration/hooks/configuration-preserves-acquisition.spec.ts"),
        "refuses configuration when another retained contributor is no longer eligible",
        ...laterRead,
      ),
      checks(
        feature("configuration/mcp-adoption/selected-batch-is-atomic.spec.ts"),
        "refuses a source document changed after discovery without reverting that foreign edit",
        ...laterRead,
      ),
      checks(
        feature("configuration/mcp-adoption/preserves-or-refuses-native-semantics.spec.ts"),
        "deduplicates equivalent host spellings without replacing exact adoption snapshots",
        "equivalence",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("configuration/instructions/records-current-projection.spec.ts"),
        "refuses contributor authority that changed after planning",
        ...laterRead,
      ),
      checks(
        feature("configuration/instructions/records-choice-and-reconciles-aliases.spec.ts"),
        "enabling records the explicit choice and reconciles aliases as one operation",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("configuration/inline-mcp/add-records-and-realizes-inline-configuration.spec.ts"),
        "adding a remote server with repeated headers records it, realizes it, and records no resolution",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("lifecycle/migrate/preview-is-pure.spec.ts"),
        "preserves the complete workspace for superseded",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("lifecycle/unpack/unpack-refuses-incomplete-membership.spec.ts"),
        "refuses missing-member without partial promotion",
        ...laterRead,
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "a byte-only settings edit refuses sync at preflight and under the real lock",
        ...laterRead,
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "refuses a required native output replaced after the write",
        ...laterRead,
      ),
      checks(
        feature("linting/run/fix-repairs-only-determined-state.spec.ts"),
        "refuses a newer lockfile before writing any alias",
        ...laterRead,
      ),
      checks(
        feature(
          "lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.spec.ts",
        ),
        "promotes a member that only carried a configuration entry",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts"),
        "refuses a replacement range the Pack's range excludes",
        ...laterRead,
      ),
      checks(
        feature("lifecycle/activation/activation-follows-desired-state.spec.ts"),
        "refuses to enable drifted acquired content without replacing it",
        ...laterRead,
      ),
      checks(
        kernel("settlement/closure.test.ts"),
        "a closure that fails after writing settings, lock, canonical content, and a projection restores all four byte-for-byte while the earlier settled closure stays committed",
        ...laterRead,
      ),
      checks(
        kernel("settlement/publication-verification.test.ts"),
        "refuses the same bytes republished through a new entry",
        ...laterRead,
      ),
      checks(
        kernel("settlement/publication-verification.test.ts"),
        "refuses an in-place foreign edit of the same length",
        ...laterRead,
      ),
    ],
  },
  {
    id: "acquisition-confirmation-and-registry-admission",
    routes: installs,
    production: [
      kernel("sources/providers/registry/prepared-package.ts"),
      kernel("planning/plan/registry-exposure.ts"),
      kernel("planning/plan/resolve-plan.ts"),
    ],
    facts:
      "The acquired source stays available through interactive confirmation. Registry eligibility and changed publisher consent depend on external authority.",
    freshness:
      "Each exposure check preceding mutation is current. A wait for another process rechecks eligibility and the material preimage.",
    work: "The source/acquisition fixture counts physical acquisitions and verifies scratch cleanup. The real-process fixture checks exact consultation requests, batch cardinality and zero applied units after conflicting work.",
    cases: [
      checks(
        "packages/core/workspace-kernel/src/sources/providers/registry/host-provider.test.ts",
        "pinned planning inspections share one extraction, reauthorize independent exposure, and release with their caller",
        ...all,
      ),
      checks(
        kernel("planning/plan/acquired-content-survives-confirmation.spec.ts"),
        "retains one source through the prompt and cleans it after refusal",
        ...currentRead,
        "correctness",
      ),
      checks(
        kernel("workspace-state/workspace/read-phase.test.ts"),
        "a new physical decision reuses only its matching semantic input and another workspace owns its own digest",
        ...all,
      ),
      checks(
        feature("publishing/archive-walk.test.ts"),
        "compares rebuilt ZIP bytes directly and observes a same-length source edit before upload",
        ...all,
      ),
      checks(
        "packages/supporting/registry-client/src/local-exact-content.test.ts",
        "a selected range and an exact local request each open one archive and refuse changed bytes",
        ...all,
      ),
      checks(
        "packages/supporting/registry-client/src/local-exact-content.test.ts",
        "admits file Registry items independently without HTTP or credential lookup",
        ...all,
      ),
      checks(eligibility, "revoked-during-confirmation", ...laterRead),
      checks(eligibility, "source-changed-during-process-contention", ...laterRead),
      checks(eligibility, "repeated-contention", ...laterRead),
      checks(eligibility, "ten-warm-revoked-during-acquisition", ...laterRead),
      checks(
        feature("lifecycle/publisher-changes-require-interactive-approval.spec.ts"),
        "a newer version from the same publisher is accepted without any approval",
        "different-decisions",
        "correctness",
      ),
    ],
  },
  {
    id: "configured-agent-membership-write",
    routes: ["agents add", "agents remove"],
    production: [
      feature("configuration/membership/atomic-membership.ts"),
      feature("configuration/membership/configure-agents.ts"),
    ],
    facts:
      "Membership verification and optional native output verification both consume the post-write configured set.",
    freshness:
      "They share one postcondition. A failed native outcome causes restoration, which independently verifies the owned and restored images.",
    work: "The native port records one settings read on success and three on a failed output including restoration. The fixture observes the real final member set.",
    cases: [
      checks(
        kernel("reconciliation/withdraws-native-artifact-parents.spec.ts"),
        "skill preserves replaced-before-admission parent authority",
        ...all,
      ),
      checks(
        kernel("reconciliation/withdraws-native-artifact-parents.spec.ts"),
        "skill preserves reappeared-after-removal parent authority",
        ...all,
      ),
      ...["add", "remove"].flatMap((action) =>
        [false, true].map((missing) =>
          checks(
            membership,
            "reads settled membership once with conditional native validation (" +
              action +
              ", missing output " +
              missing +
              ")",
            ...all,
          ),
        ),
      ),
    ],
  },
  {
    id: "native-authoring-chosen-source",
    routes: authors,
    production: [
      feature("authoring/native-projection.ts"),
      feature("authoring/create/create-extension.ts"),
      feature("authoring/fork/fork-extension.ts"),
      feature("authoring/import/import-native-extension.ts"),
      kernel("workspace-state/workspace/extension-manifest.ts"),
    ],
    facts:
      "Source resolution and the native authoring preflight consume the same package. The staged inputs used by fork and import identify the specific source root and text.",
    freshness:
      "A changed source creates a new identity. Subagent validation still enforces containment, exact text and its stricter grammar; inactive creation emits no native projection.",
    work: "Two distinct consumers cause one physical manifest and payload read and one JSON parse. Real create, fork and import cases exercise conflicting readers, source persistence and output.",
    cases: [
      ...["rule", "knowledge"].flatMap((type) =>
        [false, true].map((replace) =>
          checks(
            feature("authoring/create/authored-preflight-shares-documents.test.ts"),
            `new ${type} shares its published body until an external replacement ${replace}`,
            "demand",
            "equivalence",
            "different-decisions",
            "repeat-cause",
            "correctness",
          ),
        ),
      ),

      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "reads the desired graph and rule placement declarations once before returning the observed plans",
        ...all,
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "reads the desired graph and hook placement declarations once before returning the observed plans",
        ...all,
      ),
      packagePreflight,
      checks(
        feature("authoring/fork/package-staging.test.ts"),
        "private package staging leaves selected facts shared, refuses escaped bytes and releases its files",
        ...all,
      ),
      checks(
        feature("authoring/native-projection.test.ts"),
        "Rule source hashing and both projection consumers read the body once and parse its frontmatter once",
        ...all,
      ),
      checks(
        feature("authoring/native-projection.test.ts"),
        "Rule output rendering reads alias health only on demand and shares the walk until the next operation",
        ...all,
      ),
      ...["create", "import"].map((mode) =>
        checks(
          feature("authoring/hooks/one-inactive-declaration.test.ts"),
          "publishes one inactive declaration under the lock during " + mode,
          "demand",
          "different-decisions",
          "repeat-cause",
          "correctness",
        ),
      ),
      ...["enabled", "disabled"].map((state) =>
        checks(
          feature("authoring/import/package-enablement-is-explicit.spec.ts"),
          "persists " + state + " authored state and reconciles native entries",
          "different-decisions",
          "repeat-cause",
          "correctness",
        ),
      ),
      checks(
        feature("authoring/adopt/moves-package-into-workspace-authorship.spec.ts"),
        "retires an accepted mcp-server registry resolution while preserving enabled=false",
        "different-decisions",
        "correctness",
      ),
      checks(
        kernel("reconciliation/extensions/operations.test.ts"),
        "rolls back every authoritative surface when commit fails",
        "repeat-cause",
        "correctness",
      ),
      checks(
        nativeRefusal,
        "refuses create of rule before publishing or moving content",
        ...laterRead,
      ),
      checks(
        nativeRefusal,
        "refuses fork of hook before publishing or moving content",
        ...laterRead,
      ),
      checks(
        feature("authoring/create/hooks/creates-inactive-workspace-content.spec.ts"),
        "leaves existing native configuration untouched while inactive",
        "demand",
        "correctness",
      ),
      checks(
        feature("authoring/fork/creates-distinct-workspace-package.spec.ts"),
        "keeps a forked pack's dependency requirements unchanged",
        "correctness",
      ),
      checks(
        feature("authoring/import/hooks-preserve-native-source.spec.ts"),
        "imports without executing or changing the native source",
        "correctness",
      ),
      checks(
        feature("authoring/import/subagents/native-implementation-import.spec.ts"),
        "adds an empty runtime slot without replacing core, version, other slots or activation",
        "correctness",
      ),
    ],
  },
  {
    id: "adopt-in-place-or-move",
    routes: ["adopt"],
    production: [
      feature("authoring/adopt/adopt-extension.ts"),
      feature("authoring/native-projection.ts"),
    ],
    facts:
      "In-place adoption declares the existing package. Moving also claims and seals the old package directory.",
    freshness:
      "A second digest consumer can join preparation. Replacing the manifest before mutation refuses both paths and preserves the replacement.",
    work: "Record actual reads of the manifest and a payload for each mode with and without the second consumer. Verify exact declaration bytes and zero committed units after the edit.",
    cases: ["in-place", "move"].flatMap((mode) =>
      [false, true].map((second) =>
        checks(
          feature("authoring/adopt/adopt-extension.test.ts"),
          "package digest and adoption share source work (" +
            mode +
            ", second demand " +
            second +
            ")",
          ...all,
        ),
      ),
    ),
  },
  {
    id: "version-and-pack-edit-grammar",
    routes: ["version", "packs add", "packs remove"],
    production: [
      feature("authoring/version/change-authored-version.ts"),
      feature("authoring/pack-membership/change-pack-membership.ts"),
      kernel("workspace-state/workspace/pack-manifests.ts"),
    ],
    facts:
      "The version decision consumes a package already hashed by source resolution. The desired Pack graph and membership editor consume the same text and grammar with their own error policies.",
    freshness:
      "The Pack decoder keys on complete source text. Both candidates seal independently and refuse changed manifests under admission.",
    work: "JSON and schema decode spies count the actual grammar. The native port distinguishes shared preparation bytes from the candidate's seal and fresh admission read.",
    cases: [
      checks(
        feature("authoring/version/change-authored-version.test.ts"),
        "the package digest, canonical identity and version decision share a manifest before independent admission",
        ...all,
      ),
      checks(
        kernel("workspace-state/workspace/pack-manifests.test.ts"),
        "strict editing and tolerant evaluation share exact Pack grammar work and preserve their own errors",
        ...all,
      ),
      ...["add", "remove"].map((change) =>
        checks(
          feature("authoring/pack-membership/change-pack-membership.test.ts"),
          "shares the Pack document with its desired graph during " +
            change +
            " and refuses an edited candidate",
          ...all,
        ),
      ),
    ],
  },
  {
    id: "hook-export-source-and-resource-closure",
    routes: ["hooks export"],
    production: [
      feature("authoring/hooks/export-hook.ts"),
      feature("authoring/hooks/interchange.ts"),
    ],
    facts:
      "The package fingerprint and selected native bundle consume some of the same source files. Declaring the same entrypoint as an asset leaves one logical file.",
    freshness:
      "The end-of-preparation source seal and the check before creating a bundle independently verify source bytes.",
    work: "Two physical reads of each selected manifest and resource cover preparation and sealing. A subsequent edit forces a new read and preserves the absent destination.",
    cases: [false, true].map((duplicate) =>
      checks(
        feature("authoring/hooks/exports-self-contained-native-bundles.spec.ts"),
        "a second declared reference to the same payload adds no reads (duplicate " +
          duplicate +
          ")",
        ...all,
      ),
    ),
  },
  {
    id: "skills-handoff-integrity",
    routes: ["skills handoff"],
    production: [feature("lifecycle/handoff.ts")],
    facts:
      "AXM and the external Skills manager use different digest grammars over a common physical tree. Multiple native routes can point to one copy.",
    freshness:
      "External lock, physical referent and source integrity stay distinct. An independent seal protects the candidate.",
    work: "A four-way test counts real payload reads with/without the manager's digest and with/without the second alias. Changed content is rejected and external manager state survives.",
    cases: [
      ...[
        "rollback",
        "linked-lock-rollback",
        "preparation-only-port",
        "replaced-directory",
        "replaced-symlink",
        "different-preparation-directory",
      ].map((condition) =>
        checks(
          feature("lifecycle/handoff-preserves-selected-ownership.spec.ts"),
          "project: " + condition,
          ...laterRead,
        ),
      ),
      checks(
        feature("authoring/hooks/exports-self-contained-native-bundles.spec.ts"),
        "refuses a source edit between bundle capture and independent export confirmation",
        ...laterRead,
      ),
      checks(
        "apps/cli-e2e/src/explicit-handoff-lock.e2e.test.ts",
        "hands off only the entry from the explicitly selected external lock",
        "different-decisions",
        "correctness",
      ),
      ...[false, true].flatMap((digest) =>
        [false, true].map((alias) =>
          checks(
            feature("lifecycle/handoff.test.ts"),
            "a manager digest and second native route add no payload reads (manager digest " +
              digest +
              ", alias " +
              alias +
              ")",
            ...all,
          ),
        ),
      ),
    ],
  },
  {
    id: "publish-payload-and-authorization",
    routes: publish,
    production: [feature("publishing/publish/use-case.ts")],
    facts:
      "Declared packages and an explicit upstream directory both provide an archive to staging and authoritative Registry preview. Directory admission uses a temporary workspace.",
    freshness:
      "Current session, remote revision, source bytes and consent govern upload. An edit while external preview waits blocks publication.",
    work: "Read the payload once for multiple archive consumers, independently recheck after an edit, compare the exact published bytes and verify when the transport makes zero upload calls.",
    cases: [
      checks(
        "packages/core/workspace-kernel/src/sources/git/ignore-inputs.test.ts",
        "fresh package walks reuse the empty root fingerprint and discover a newly added ignore file",
        ...all,
      ),
      checks(
        "packages/core/registry-protocol/src/unstable/registry/publication-set.test.ts",
        "derives each local decision digest once and independently verifies a returned response",
        ...all,
      ),
      checks(
        "apps/cli-e2e/src/publish-existing-directory-without-setup.spec.ts",
        "previews, publishes, and installs without converting the creator source",
        "different-decisions",
        "repeat-cause",
        "correctness",
      ),
      checks(
        "apps/cli-e2e/src/packs.e2e.test.ts",
        "publishes dependencies and pack",
        "different-decisions",
        "correctness",
      ),
      checks(
        "apps/cli-e2e/src/packs.e2e.test.ts",
        "blocks a pack when omitted dependencies are unavailable",
        "demand",
        "correctness",
      ),
      ...["declared", "directory"].map((source) =>
        checks(
          publication,
          source +
            " publication shares the selected payload with archive consumers and detects a changed source",
          ...all,
        ),
      ),
      checks(
        feature("publishing/authorization/publishing-requires-a-signed-in-person.spec.ts"),
        "reports a signed-out publish, offers sign-in, and dispatches nothing",
        "demand",
        "correctness",
      ),
      checks(
        feature("publishing/authorization/publishing-requires-a-signed-in-person.spec.ts"),
        "uploads the exact previewed bytes under the publisher's own session with every conditional binding",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("publishing/source-state/prepared-distribution-is-revalidated.spec.ts"),
        "ignore selection and archive assembly share one directory listing and publishing refuses a redirected directory",
        ...all,
      ),
      checks(
        feature("publishing/source-state/prepared-distribution-is-revalidated.spec.ts"),
        "source changed while authoritative preview is pending: true",
        ...laterRead,
      ),
      checks(
        feature("publishing/preflight/existing-versions-skip-before-preparation.spec.ts"),
        "bare selection uploads exactly the versions the Registry lacks",
        "demand",
        "correctness",
      ),
    ],
  },
  {
    id: "visibility-remote-and-authored-intent",
    routes: ["visibility status", "visibility reconcile", "visibility set"],
    production: [feature("publishing/lifecycle/visibility.ts")],
    facts:
      "Status and reconciliation compare authored repository intent and an observed Registry revision. The explicit setter runs with only management ports.",
    freshness:
      "A subsequent edit supplies a new intent. Conditional remote mutation must use the observed revision.",
    work: "The physical source recorder sees one read for two manifest consumers. Explicit mutation fixtures inspect transport method, conditional headers, durable outcome and no-change behavior.",
    cases: [
      checks(
        visibility,
        "status and a second manifest reader share bytes, then a later evaluation observes changed intent",
        ...all,
      ),
      ...["changed", "already-satisfied", "rejected", "not-established"].map((name) =>
        checks(explicitVisibility, name, "different-decisions", "correctness"),
      ),
    ],
  },
  {
    id: "skill-install-result-readback",
    routes: [
      "sync",
      "install",
      "update",
      "skills install",
      "skills update",
      "packs install",
      "packs update",
    ],
    production: [
      kind("skills/manager.ts"),
      kernel("reconciliation/materialize.ts"),
      kind("skills/lifecycle/install/plan.ts"),
      kind("skills/lifecycle/adapters/installation.ts"),
    ],
    facts:
      "An applied Skill already has a realized directory. The artifact counts that directory's files. Calls without a materialization can resolve the accepted route.",
    freshness:
      "Native directory contents are counted after the transition. A new file is visible to the next count.",
    work: "The fallback incurs one accepted location lookup. Repeated counts on the realized route add zero lookups while returning the current on-disk file count.",
    cases: [
      checks(
        kind("skills/react-router-portable-install.test.ts"),
        "preserves the full portable tree under its source-qualified canonical path",
        ...all,
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "fresh Skill ownership after placing native links detects a competing canonical body edit",
        ...all,
      ),

      checks(
        kernel("projection/agent-output-observation.test.ts"),
        "observes Skill ownership without opening native Hook configuration",
        ...all,
      ),
      checks(
        kernel("locations/directory-listings.test.ts"),
        "closure discovery confirms repeated directory names, observes a competing addition and reopens after settlement",
        ...all,
      ),
      checks(
        kernel("locations/selected-directory-links.test.ts"),
        "selected Skill links share sibling spelling, recheck source parents and discover redirected and legacy owners",
        ...all,
      ),
      ...[false, true].map((removal) =>
        checks(
          feature("sync/postconditions-share-observation.test.ts"),
          "Skill ownership reads one native body and accepted package integrity detects a later edit, retirement " +
            removal,
          ...all,
        ),
      ),
      checks(
        kernel("workspace-state/workspace/canonical-observation.test.ts"),
        "an accepted publication location requires the current named manifest and content directory",
        ...laterRead,
      ),
      checks(
        kernel("projection/skill-output-sources.test.ts"),
        "Skill output ownership uses current declarations and accepted sources for direct and Pack members",
        ...all,
      ),
      checks(
        feature("sync/shares-inventory-observation.test.ts"),
        "rechecks observed inventory before applying a prepared sync",
        ...laterRead,
      ),
      checks(
        feature("sync/shares-inventory-observation.test.ts"),
        "refuses a native config alias introduced between preview and the acquired sync",
        ...laterRead,
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "Skill placement rereads membership changed by a competing writer during acquisition",
        ...all,
      ),
      checks(
        kernel("reconciliation/extensions/declaration.test.ts"),
        "preserves settings and Registry binding changed before the declaration writer is admitted",
        ...laterRead,
      ),
      ...[
        "unchanged",
        "startup defaults",
        "current",
        "replacement",
        "unversioned",
        "foreign port",
      ].map((mode) =>
        checks(
          kernel("workspace-state/workspace/adapters/filesystem/document-grammar.test.ts"),
          `settings publication checks the live patch base through its selected filesystem: ${mode}`,
          ...all,
        ),
      ),
      checks(
        "packages/core/extension-kinds/src/skills/materialization.test.ts",
        "concurrent Skill destinations share only an active native source inspection",
        ...all,
      ),
      ...["redirected", "dangling"].map((mode) =>
        checks(
          "packages/core/extension-kinds/src/skills/materialization.test.ts",
          `Skill placement inspects the source once and reopens its actual route after directory preparation: ${mode}`,
          ...all,
        ),
      ),
      ...[false, true].map((changed) =>
        checks(
          kernel("workspace-state/workspace/adapters/filesystem/document-grammar.test.ts"),
          "writers share selected document grammar only after checking current settings and lossless lockfile bytes, changed: " +
            changed,
          ...all,
        ),
      ),
      ...[
        "unchanged",
        "edit",
        "alternate-port",
        "independent",
        "unknown-version",
        "without-version-service",
        "empty-query",
        "split-demands",
        "changed-between-decisions",
        "changed-lock",
      ].map((scenario) =>
        checks(
          kernel("workspace-state/workspace/workspace-operations.test.ts"),
          "first workspace decision validates initialized settings and lock against its own source: " +
            scenario,
          ...all,
        ),
      ),
      ...[
        "unchanged",
        "replaced",
        "malformed",
        "unsupported-unchanged",
        "unsupported-replaced",
      ].map((change) =>
        checks(
          "apps/cli/src/settings-select-default-registry.spec.ts",
          "confirms the constructed workspace settings when Registry selection first runs after a query (" +
            change +
            ")",
          ...all,
        ),
      ),
      ...["native", "unversioned"].map((port) =>
        checks(
          kernel("workspace-state/workspace/transaction-file-reads.test.ts"),
          "confirms admitted documents with a " +
            port +
            " port, sees a competing same-length edit and releases them after rollback",
          ...all,
        ),
      ),
      ...["native output", "lockfile"].map((input) =>
        checks(
          feature("sync/postconditions-share-observation.test.ts"),
          "a materializer claims its documents once and retains a competing " +
            input +
            " through outer rollback",
          ...all,
        ),
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "renders realized Skill targets without rereading membership before independent verification",
        ...all,
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "a required native output refuses removal of the canonical package after presence is observed",
        "different-decisions",
        "correctness",
      ),
      checks(
        feature("sync/postconditions-share-observation.test.ts"),
        "refuses a required native output replaced after the write",
        ...laterRead,
      ),
      checks(
        kind("skills/lifecycle/adapters/installation-native-targets.test.ts"),
        "reads the realized file count without resolving its accepted location again",
        ...all,
      ),
    ],
  },
];
