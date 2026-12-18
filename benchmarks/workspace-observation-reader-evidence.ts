import type { DirectPath } from "./workspace-observation-direct.js";

const sharedSyntax = {
  source:
    "packages/core/workspace-kernel/src/workspace-state/workspace/workspace-operations.test.ts",
  name: "readers share raw syntax by grammar and keep independent answers and failures",
  proves: ["equivalence", "different-decisions", "correctness"] as const,
};
const selectedSyntax = {
  ...sharedSyntax,
  name: "selected grammars keep interleaved files distinct and a private staging port owns its decoded input",
};
export const readerPaths: ReadonlyArray<DirectPath> = [
  {
    id: "workspace-inventory",
    routes: [
      "list",
      "skills list",
      "mcps list",
      "subagents list",
      "rules list",
      "hooks list",
      "knowledge list",
      "packs list",
    ],
    production: [
      "packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/workspace-records.ts",
      "packages/core/workspace-kernel/src/workspace-state/observed/scanners/agent-dir.ts",
      "packages/core/workspace-kernel/src/workspace-state/observed/service.ts",
    ],
    facts:
      "Root and typed inventory consume the selected local documents, desired graph and package inventory. Presence and inspection remain separate decisions.",
    freshness:
      "Remote assessment and requested document inspection increase demand. A changed workspace or command gets a fresh physical view.",
    work: "One root and typed view share measured document and directory reads. Ordinary listing opens zero Knowledge documents.",
    cases: [
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/workspace/initialized-directories.test.ts",
        name: "a confirmed authored root shares its validation, while child and root substitutions are refused",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/observed/__tests__/service.test.ts",
        name: "selected Subagent and Skill inventories share their native readers with a combined agent report",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.spec.ts",
        name: "the root and typed inventory consume the same workspace documents and package directory",
        proves: ["demand", "equivalence", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.spec.ts",
        name: "does not read Knowledge documents until inspection is requested",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.spec.ts",
        name: "retains healthy rows and marks unreadable presence unknown",
        proves: ["different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "selected-package-inspection",
    routes: [
      "show",
      "skills show",
      "mcps show",
      "subagents show",
      "rules show",
      "hooks show",
      "knowledge show",
      "packs show",
      "check",
      "skills check",
      "mcps check",
      "subagents check",
      "rules check",
      "hooks check",
      "knowledge check",
      "packs check",
    ],
    production: [
      "packages/core/workspace-features/src/inspection/show/render-subagent.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/extension-manifest.ts",
      "packages/core/workspace-features/src/inspection/show/local-inspection.ts",
      "packages/core/workspace-features/src/inspection/check/local-check.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/verified-file-reads.ts",
    ],
    facts:
      "A selected package and compatible path aliases can use the same captured bytes. Renderers and strict checks apply independent completeness and identity decisions.",
    freshness:
      "An embedded check requires fresh assurance for current file identities. A same-size edit with indistinguishable timestamps triggers another byte read.",
    work: "Physical byte witnesses distinguish alias reuse, fresh referents and strict rereads.",
    cases: [
      {
        source: sharedSyntax.source,
        name: "a feature reads package integrity and change status with one directory walk per query",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/workspace/materialized-tree.test.ts",
        name: "a package validator and source hash use the same regular file bytes and refresh a changed tree",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      sharedSyntax,
      selectedSyntax,
      {
        source: "packages/core/workspace-kernel/src/projection/generation.test.ts",
        name: "the Subagent deletion guard and rollback share only the same native file's exact UTF-8 digest",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        ...selectedSyntax,
        source: "packages/core/workspace-kernel/src/projection/generation.test.ts",
        name: "a fresh projection read uses only its own live publication and hashes an external replacement",
      },
      {
        source: "packages/core/workspace-features/src/inspection/show/render-subagent.spec.ts",
        name: "two runtime render decisions share one contained package and fresh inspection renders an edited portable source",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts",
        name: "root check resolves the selected rule path and reapplies an explicit type filter to the same native file",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/inspection/show/content-read-view.test.ts",
        name: "compatible content queries share alias bytes and strict inspection sees a changed referent",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/inspection/show/content-read-view.test.ts",
        name: "a stricter check reads bytes again when size and mtime cannot distinguish an edit",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts",
        name: "skills show and check resolve the selected manifest and refuse the missing path",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts",
        name: "subagents show and check resolve the selected manifest and refuse the missing path",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts",
        name: "rules show and check resolve the selected manifest and refuse the missing path",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts",
        name: "knowledge show and check resolve the selected manifest and refuse the missing path",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts",
        name: "packs show and check resolve the selected manifest and refuse the missing path",
        proves: ["demand", "different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "knowledge-discovery",
    routes: [
      "knowledge concepts capabilities",
      "knowledge concepts resolve",
      "knowledge concepts query",
      "knowledge concepts get",
      "knowledge concepts related",
      "knowledge lint",
    ],
    production: [
      "packages/core/workspace-features/src/knowledge-query/knowledge-capture.ts",
      "packages/core/workspace-features/src/knowledge-query/knowledge-revision.ts",
      "packages/core/workspace-features/src/knowledge-query/corpus/installed-corpus.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/knowledge-inspection.ts",
    ],
    facts:
      "Discovery scopes its corpus to enabled bundles. Capabilities, selections and document consumers retain different answers over shared package syntax and source content.",
    freshness:
      "An edit changes the corpus revision. Verification rereads source bytes, and a changing corpus can refuse capture. Retained consumers beyond scope observe current data.",
    work: "Query preparation requests only selected corpus documents. The package reader tests count shared reads and fresh-phase or interruption retries.",
    cases: [
      sharedSyntax,
      selectedSyntax,
      {
        source: "apps/cli-e2e/src/knowledge.e2e.test.ts",
        name: "lints OKF resource paths, succeeding on warnings and failing on errors",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
        name: "owner fallback and strict validation share syntax but keep their own identity decisions",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
        name: "rerun an inspection whose first consumer was interrupted",
        proves: ["repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/knowledge-query/corpus/reads-only-enabled-selected-corpus.spec.ts",
        name: "includes instruction-hidden concepts, excludes disabled bundles, and observes later source edits",
        proves: ["demand", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/knowledge-query/get/rejects-changed-revision.spec.ts",
        name: "accepts the observed revision and rejects it after source bytes change",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/knowledge.e2e.test.ts",
        name: "returns source-faithful concepts and validates queries",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/knowledge.e2e.test.ts",
        name: "discovers versioned concepts through query, pagination, resolution, retrieval, and graph navigation",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
    ],
  },
  {
    id: "staged-local-lint",
    routes: ["lint"],
    production: [
      "packages/core/workspace-features/src/linting/run/lint-workspace.ts",
      "packages/core/workspace-features/src/linting/run/agent-scopes.ts",
      "packages/core/workspace-features/src/linting/catalog/workspace-read-model/lint-workspace.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/location.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/canonical-observation.ts",
      "packages/core/workspace-features/src/linting/run/staged-workspace.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/read-view.ts",
    ],
    facts:
      "Lint evaluates the selected staged or working workspace, scopes document inputs explicitly and derives rule findings over that source.",
    freshness:
      "A captured Git-index view has its own source and user settings. Applying repairs uses separately admitted live state.",
    work: "The captured index survives concurrent changes, avoids live user-settings reads and preserves missing or unreadable states.",
    cases: [
      sharedSyntax,
      selectedSyntax,
      {
        source: "packages/core/workspace-features/src/linting/run/scoped-document-work.test.ts",
        name: "normal and strict lint reuse the selected and user documents while a changed home and fresh verification read their own bytes",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.test.ts",
        name: "canonical health and authored reference resolution share the same manifest parse and keep their respective decisions",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/workspace/read-phases-have-bounded-lifetimes.spec.ts",
        name: "shares narrow and inventory lock decodes only within the owning phase",
        proves: ["demand", "equivalence", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/workspace/read-phases-have-bounded-lifetimes.spec.ts",
        name: "a captured Git-index view neither aliases live bytes nor inherits user settings",
        proves: ["demand", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.spec.ts",
        name: "keeps an admitted view stable when an alias and the live index change before observation",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/linting/run/git-index-requires-a-resolved-index.spec.ts",
        name: "refuses to repair a working tree while reporting on the Git index",
        proves: ["different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "instruction-discovery",
    routes: [
      "install",
      "instructions status",
      "instructions enable",
      "instructions disable",
      "instructions adopt",
      "update",
      "rules update",
      "knowledge update",
      "sync",
      "lint",
    ],
    production: [
      "packages/core/workspace-features/src/lifecycle/install/install-extensions.ts",
      "packages/core/workspace-kernel/src/projection/instructions/instructions.ts",
      "packages/core/workspace-kernel/src/projection/instructions/instruction-status.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/read-phase.ts",
    ],
    facts:
      "Discovery selects the effective authority and instruction filenames. Distinct configured agents consume the same tree when their underlying paths match.",
    freshness:
      "The first demanded capability completes its scratch probe before discovery. A real write, source change, independent verification or operation exit retires the tree.",
    work: "The native sentinel directory is listed once per stable traversal. A current update walks it once before and once under admission.",
    cases: [
      ...[
        "preserves a competing file occupying a proposed probe target",
        "retains a replaced probe target with identical bytes and a redirected probe link",
        "retains a competing probe link with the same spelling",
        "cleans the uniquely addressed probe on a port without link inode identity",
      ].map((name) => ({
        source:
          "packages/core/workspace-kernel/src/projection/instructions/native-instruction-boundaries.spec.ts",
        name,
        proves: ["different-decisions", "correctness"] as const,
      })),
      {
        source:
          "packages/core/workspace-kernel/src/projection/instructions/shares-workspace-discovery.test.ts",
        name: "fresh instruction admissions reuse exact address digests and observe edits without rehashing unchanged targets",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/lifecycle/install/apply-realizes-the-previewed-closure.spec.ts",
        name: "an install preview reads instruction status only on demand and shares it across consumers",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/projection/instructions/shares-workspace-discovery.test.ts",
        name: "implicit capability demand shares one tree across concurrent projections and later readers until mutation or independent verification",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/lifecycle/update/no-op-work-is-bounded.spec.ts",
        name: "a root update of current entries acquires and writes nothing and observes them a fixed number of times in each phase",
        proves: ["demand", "equivalence", "repeat-cause", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/instructions-file-options.e2e.test.ts",
        name: "instructions enable records the selected source file and --gitignore policy",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/instructions-file-options.e2e.test.ts",
        name: "instructions enable records the selected source file and --no-gitignore policy",
        proves: ["demand", "different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "projection-invariants",
    routes: [
      "check",
      "skills check",
      "mcps check",
      "subagents check",
      "rules check",
      "hooks check",
      "knowledge check",
      "packs check",
      "lint",
      "sync",
      "uninstall",
    ],
    production: [
      "packages/core/workspace-kernel/src/projection/invariant-facts.ts",
      "packages/core/workspace-features/src/inspection/check/local-check.ts",
      "packages/core/workspace-features/src/sync/sync-workspace.ts",
      "packages/core/workspace-features/src/linting/run/lint-workspace.ts",
    ],
    facts:
      "Projection owners bind the desired graph, aggregate participant selection, selected Subagent names, layout and canonical handoff. Distinct verdicts and failures belong to each selected consumer.",
    freshness:
      "Different graph, strict handoff, layout, all-participant scope and independent admission require distinct evaluations.",
    work: "Two concurrent equivalent selections issue one participant file read. A fresh verification reads the changed file independently.",
    cases: [
      {
        source: "packages/core/workspace-features/src/inspection/check/projection-bounds.test.ts",
        name: "projection facts share concurrent equivalent participants and separate graph, selection, strict evidence, layout and fresh authority",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/inspection/check/projection-bounds.test.ts",
        name: "retains aggregate read failures when an unrelated contributor type is incomplete",
        proves: ["different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "native-config-and-mcp",
    routes: [
      "mcps adopt",
      "mcps list",
      "mcps import",
      "mcps show",
      "mcps check",
      "hooks show",
      "hooks check",
      "sync",
      "uninstall",
      "skills uninstall",
      "hooks uninstall",
      "subagents uninstall",
      "mcps uninstall",
      "lint",
    ],
    production: [
      "packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts",
      "packages/core/workspace-kernel/src/agent-adapters/native-config-syntax.ts",
      "packages/core/workspace-kernel/src/projection/mcps/inspection.ts",
      "packages/core/workspace-kernel/src/projection/agent-output-observation.ts",
    ],
    facts:
      "Native config readers can share source bytes, syntax and selected MCP location observations. Strict JSON and tolerant JSONC apply their own grammar. Alias, malformed and absent evidence remain explicit.",
    freshness:
      "An independent operation or real edit retires MCP observations. Caller-owned native resolution captures have their own physical view.",
    work: "The syntax, MCP and inventory fixtures count native reads, compare independently captured outputs and retain healthy sibling results.",
    cases: [
      {
        source: "packages/core/workspace-kernel/src/projection/mcps/inspection.test.ts",
        name: "a locked native reader reacquires the file and shares only syntax for its exact current grammar and text",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/settlement/selected-document-preimages.test.ts",
        name: "native consumer readback confirms locked bytes and reacquires a replaced file on the same host",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/agent-adapters/mcps/sync-prepared-inputs.test.ts",
        name: "post-write consumer reporting includes only admitted current aliases of the written config",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/native-address.test.ts",
        name: "a native descendant proves its ordinary root spelling once and a redirected parent loses that authority",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.spec.ts",
        name: "a prepared parent receipt refuses a replacement and never owns a preexisting directory",
        proves: ["equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      ...[
        "lock preparation observes its exclusive leaf once and retains its identity for cleanup",
        "a parent replaced while preparing the write is refused before mkdir",
        "refuses the next mkdir inside a competing replacement of its created parent",
        "a replacement of the final directory during journal recording refuses the creation",
      ].map((name) => ({
        source: "packages/core/workspace-kernel/src/settlement/runtime-directories.test.ts",
        name,
        proves: ["repeat-cause", "correctness"] as const,
      })),
      {
        source: "packages/core/workspace-kernel/src/settlement/runtime-directories.test.ts",
        name: "a replaced existing ancestor stops the next mkdir after the first component was published",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/agent-adapters/mcps/sync-prepared-inputs.test.ts",
        name: "a route retargeted after the first dry run is refused for the second",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      sharedSyntax,
      selectedSyntax,
      {
        source: "packages/core/workspace-kernel/src/projection/native-package-references.test.ts",
        name: "a fresh retirement guard finds a registration introduced under a previously absent native directory",
        proves: ["demand", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/workspace/physical-observations-preserve-live-boundaries.spec.ts",
        name: "a finite native selection resolves present entries before absent future addresses and follows a replaced workspace root",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/planning/plan/execution-review-rejects-intervening-edits.spec.ts",
        name: "a native Hook configuration replaced during execution review invalidates the prepared candidate",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/native-location-set.test.ts",
        name: "a directly selected Skill directory supplies only a matching link spelling and a retarget during inspection is followed live",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/native-location-set.test.ts",
        name: "optional native files share their physical parent and a fresh capture follows a redirected directory and newly introduced file link",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/native-location-set.test.ts",
        name: "grouping and resolving selected native children share their live physical parent only inside one inventory",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/sync/postconditions-share-observation.test.ts",
        name: "a restore refuses a native namespace replaced after its package row was confirmed and preserves both directories",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/sync/postconditions-share-observation.test.ts",
        name: "a restore independently checks a retained native Skill link redirected after the accepted row comparison",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/sync/postconditions-share-observation.test.ts",
        name: "a restore's ownership inventory reopens a retained native Skill link redirected after placement",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/native-location-set.test.ts",
        name: "one searched workspace directory settles missing optional native paths and a new capture follows an introduced alias",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/live.test.ts",
        name: "the selected native resolver follows an existing alias once and respects changed and foreign filesystem authorities",
        proves: ["equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/selected-directory-links.test.ts",
        name: "two candidate links to another store inspect its current shared source once and detect a redirected package",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/selected-directory-links.test.ts",
        name: "a finite location captures the current selected link and accepts directory names only from their source",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/container-receipts.test.ts",
        name: "a parent receipt reuses only its current child admission on the same native port and refuses a redirected parent",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/settlement/transaction.test.ts",
        name: "a queued workspace file claim uses its original bounded selection and refuses a retarget before entering the writer",
        proves: ["demand", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/workspace-markers.test.ts",
        name: "a live parent identity confirms absent markers and refuses outside creation, replacement and dangling-link activation",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/locations/workspace-markers.test.ts",
        name: "admission stops at one genuinely missing directory and sees nested markers on the next attempt",
        proves: ["demand", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/agent-adapters/subagents/sync.test.ts",
        name: "refuses a prepared file after any reader alias changes physical destination",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-kernel/src/agent-adapters/mcps/sync-prepared-inputs.test.ts",
        name: "a foreign edit before the locked read is rendered again and preserved",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/agent-adapters/native-config-readers.test.ts",
        name: "two proposals share configured alias resolution and a fresh selection detects a new co-reader: existing",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/agent-adapters/mcps/config-writer.test.ts",
        name: "previews an MCP removal without acquiring a publication lock and reopens the live file on apply",
        proves: ["demand", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/configuration/mcp-adoption/discover.test.ts",
        name: "native import discovery shares one source read across selections and rechecks changed MCP input in fresh verification",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/inspection/check/projection-bounds.test.ts",
        name: "native output readers capture one inventory for equivalent selections and rebuild it for changed decisions, resolver ownership and fresh verification",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/agent-adapters/native-config-syntax.test.ts",
        name: "keeps a strict JSON reader's grammar when a JSONC reader shared the text",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/projection/mcps/inspection.test.ts",
        name: "retires MCP observations with the enclosing workspace phase",
        proves: ["equivalence", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/projection/mcps/inspection.test.ts",
        name: "retains a healthy container beside a malformed aliased container",
        proves: ["different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-kernel/src/projection/agent-output-observation.test.ts",
        name: "answer exactly as a fresh capture would",
        proves: ["repeat-cause", "correctness"],
      },
    ],
  },
  {
    id: "source-selection",
    routes: ["install", "discover", "list", "update", "skills update"],
    production: [
      "packages/core/workspace-features/src/lifecycle/install/install-extensions.ts",
      "packages/core/workspace-features/src/discovery/discover-extensions.ts",
      "packages/core/workspace-features/src/inspection/extension-list/assessment.ts",
      "packages/core/workspace-kernel/src/sources/shared-acquisitions.ts",
      "packages/core/workspace-kernel/src/sources/providers/http.ts",
      "packages/core/workspace-kernel/src/sources/git/operations.ts",
    ],
    facts:
      "Source resolution binds the concrete provider and revision. Distinct package paths can inspect the same checkout. A digest-bearing index distinguishes current, changed, missing and locally drifted Skills.",
    freshness:
      "Git inspection compares the advertised commit without checkout. Acquisition shares checkouts by revision. Each selection reads the current index, and independently admitted local evidence can refuse a selected candidate.",
    work: "The Git fixture counts clone operations. The HTTP publisher records each request path and response-body size.",
    cases: [
      {
        source: "packages/core/workspace-kernel/src/sources/shared-acquisitions.test.ts",
        name: "parallel and independent selections hash one exact inherited Git transport until the authority or workspace changes",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/lifecycle/install/selects-requested-source-extensions.spec.ts",
        name: "rechecks the selected workspace after an interactive install choice and refuses an intervening settings edit",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/discovery/discover-clone-share.test.ts",
        name: "shares one clone per revision while resolving each recommendation's own path",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/extension-list/assesses-advertised-git-revisions.spec.ts",
        name: "compares commits without fetching trees, even when only a sibling changed",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source: "packages/core/workspace-features/src/lifecycle/update/http-index-work.test.ts",
        name: "two verified indexed Skills select the current publisher offers once and read payloads only for changed identities or local drift",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
    ],
  },
  {
    id: "registry-provider-metadata",
    routes: [
      "list",
      "skills list",
      "mcps list",
      "subagents list",
      "rules list",
      "hooks list",
      "knowledge list",
      "packs list",
      "update",
      "install",
      "sync",
    ],
    production: [
      "packages/core/workspace-kernel/src/workspace-state/workspace/read-view.ts",
      "packages/supporting/registry-client/src/registry-client-factory.ts",
    ],
    facts:
      "Only a current Registry-aware selection requests remote metadata. Its selected client binding issues and shares the requests.",
    freshness:
      "A write retires the provider scope. A later reader under the operation rejoins a new provider generation, and independent validation owns a separate read.",
    work: "Recorded transport requests distinguish the original capture, changed provider metadata and post-probe fresh reads.",
    cases: [
      {
        source:
          "packages/core/workspace-kernel/src/workspace-state/workspace/registry-read-view.test.ts",
        name: "shares registry metadata within a workspace view and invalidates it before writing",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.spec.ts",
        name: "reports local state without assessing deprecated and archived metadata",
        proves: ["demand", "different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "published-view",
    routes: ["view"],
    production: [
      "apps/cli/src/root/view/command.ts",
      "apps/cli/src/runtime.ts",
      "packages/core/workspace-features/src/inspection/view/view-extension.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/settings-reader.ts",
    ],
    facts:
      "A local name and explicit type select a published identity from configured sources. Fully qualified Skill or Hook metadata and fields resolve the invocation Registry independently of lock or layout. Only full Hook bodies require configured agents and exact Hook authorization.",
    freshness:
      "A named Registry selects that exact endpoint. Missing local targets stop before contacting it.",
    work: "Short names share local settings with other workspace readers. Default or named Registry selection for fully qualified Skill and Hook metadata reads project settings once, with zero lock or layout reads. The process controls compare document, field and explicit Registry selection for both kinds.",
    cases: [
      {
        source: "apps/cli/src/settings-select-default-registry.spec.ts",
        name: "shares working settings between invocation selection and workspace readers while preserving each lifetime",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "apps/cli/src/direct-workspace-readers.test.ts",
        name: "lock export, typed view and agent selection share only the documents each operation demands",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/view/public-metadata-requires-no-management-access.spec.ts",
        name: "reads a public index without a workspace service",
        proves: ["demand", "different-decisions", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/inspection/view/reports-missing-targets-and-fields.spec.ts",
        name: "an absent local name is refused before any Registry request",
        proves: ["demand", "different-decisions", "correctness"],
      },
    ],
  },
  {
    id: "persisted-lock-export",
    routes: ["lock export"],
    production: [
      "packages/core/workspace-features/src/inspection/lock-export.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/lockfile-reader.ts",
    ],
    facts:
      "Export reads the selected persisted lock strictly and derives the CycloneDX document from those accepted resolutions.",
    freshness:
      "The current lock bytes serve a repeated export. A fresh verification rejects unsupported bytes and leaves them intact.",
    work: "The direct fixture observes one lock read and zero settings reads for export alone. Export from a workspace with no installed packages exercises the shipped command.",
    cases: [
      {
        source: "packages/core/workspace-kernel/src/workspace-state/desired/lockfile/toml.test.ts",
        name: "checks each accepted Pack declaration once per wire decode or encode and refuses changed dependencies",
        proves: ["demand", "equivalence", "different-decisions", "correctness"],
      },
      {
        source: "apps/cli/src/direct-workspace-readers.test.ts",
        name: "lock export, typed view and agent selection share only the documents each operation demands",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/lock-export.e2e.test.ts",
        name: "exports one captured lock without installed files, setup, credentials, or network enrichment",
        proves: ["demand", "equivalence", "correctness"],
      },
      {
        source: "apps/cli-e2e/src/lock-export.e2e.test.ts",
        name: "refuses a newer lock without repairing it",
        proves: ["different-decisions", "repeat-cause", "correctness"],
      },
    ],
  },
  {
    id: "configured-agent-list",
    routes: ["agents list"],
    production: [
      "packages/core/workspace-features/src/configuration/membership/configure-agents.ts",
      "apps/cli/src/root/agents/list.ts",
    ],
    facts:
      "Agent detection combines selected workspace membership with workstation evidence. The chosen filter decides which rows to return.",
    freshness:
      "Fresh reads after workstation or settings changes can change detection. Shared native directories alone do not establish membership.",
    work: "The direct fixture repeats agent listing with the available filter over the same observed settings and lock. The detection fixture changes real directories and checks the resulting membership.",
    cases: [
      {
        source: "apps/cli/src/direct-workspace-readers.test.ts",
        name: "lock export, typed view and agent selection share only the documents each operation demands",
        proves: ["demand", "equivalence", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts",
        name: "keeps workstation evidence independent of generated project directories",
        proves: ["demand", "different-decisions", "repeat-cause", "correctness"],
      },
      {
        source:
          "packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts",
        name: "reports available agents from real workspace state",
        proves: ["different-decisions", "correctness"],
      },
    ],
  },
];
