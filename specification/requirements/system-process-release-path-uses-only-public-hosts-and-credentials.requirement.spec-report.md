---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/release-path-uses-only-public-hosts-and-credentials.requirement.spec.md#release-automation-uses-only-public-distribution-boundaries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release automation uses only public distribution boundaries

## Statement

AXM release preparation, production and publication shall distribute only through the declared public GitHub, npm, Homebrew and Cloudflare R2 distribution hosts with their publication credentials. Optional independently configured task caches may supply deterministic prerequisites using read-only credentials confined to cache setup; disabling remote caching shall preserve the release task graph.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Provider-owned action implementations and package-manager behavior remain outside the repository source boundary.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-path-uses-only-public-hosts-and-credentials`.

## Evidence

Repository checks using contract (per-change).

The release workflows, their root task definitions and the transitively imported release scripts expose every committed host and repository-secret reference used by release automation.

**test: axm:test (scripts/release-path-uses-only-public-hosts-and-credentials.test.ts)**. Discovers the committed release workflows and their transitive root-script graph, rejects host and repository-secret references outside explicit allowlists, and proves both rejection paths with a fixture workflow.

## Verification

- [Repository checks in release-path-uses-only-public-hosts-and-credentials.test.ts](<../../scripts/release-path-uses-only-public-hosts-and-credentials.test.ts>)

---

[View source](<../../specs/requirements/system/process/release-path-uses-only-public-hosts-and-credentials.requirement.spec.md#release-automation-uses-only-public-distribution-boundaries>)
