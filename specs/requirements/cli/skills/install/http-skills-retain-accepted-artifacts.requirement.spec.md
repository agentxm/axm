---
type: requirement-spec
id: cli_skills_install_http-skills-retain-accepted-artifacts
verification:
  - name: "Platform checks in http-skills-retain-accepted-artifacts.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/skills/http-skills-retain-accepted-artifacts.test.ts
---

# HTTP skills retain accepted bytes through their lifecycle

## Statement

AXM shall reuse accepted HTTP skill references only for matching sources, entries, bindings, artifact URLs, kinds and digests, download each required artifact once per candidate, recognize verified gzip tar bytes even when labelled application/x-tar, preserve payloads and record their digests separately from tree integrity, restore and reinstall from the lock without consulting an index or accepting changed bytes, advance accepted content including supporting files only through explicit update, and withdraw owned native artifacts and accepted resolution on uninstall.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/http-skills-retain-accepted-artifacts`.

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
