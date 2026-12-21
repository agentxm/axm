---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/install/http-skills-retain-accepted-artifacts.requirement.spec.md#http-skills-retain-accepted-bytes-through-their-lifecycle"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# HTTP skills retain accepted bytes through their lifecycle

## Statement

AXM shall reuse accepted HTTP skill references only for matching sources, entries, bindings, artifact URLs, kinds and digests, download each required artifact once per candidate, recognize verified gzip tar bytes even when labelled application/x-tar, preserve payloads and record their digests separately from tree integrity, restore and reinstall from the lock without consulting an index or accepting changed bytes, advance accepted content including supporting files only through explicit update, and withdraw owned native artifacts and accepted resolution on uninstall.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/http-skills-retain-accepted-artifacts`.

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in http-skills-retain-accepted-artifacts.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/skills/http-skills-retain-accepted-artifacts.test.ts>)

---

[View source](<../../specs/requirements/cli/skills/install/http-skills-retain-accepted-artifacts.requirement.spec.md#http-skills-retain-accepted-bytes-through-their-lifecycle>)
