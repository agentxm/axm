---
type: requirement-spec
id: extensions_publishing_skill-envelope-keeps-upstream-content
verification:
  - name: "Memory checks in skill-envelope-keeps-upstream-content.test.ts"
    source: ../../../../packages/core/extension-content/src/packaging/skill-envelope-keeps-upstream-content.test.ts
---

# Skill publication separates publisher identity from unchanged upstream content

## Statement

Skill distribution admission shall validate publisher identity and version in the package envelope independently of the upstream SKILL.md display name and metadata, require the skill payload, and return the submitted archive unchanged; cosmetic authoring conformance shall not be an ingest requirement. Contained relative links, including cycles, shall remain payload; escaping links and ambiguous extraction topology shall be refused.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extensions/publishing/skill-envelope-keeps-upstream-content`.

## Evidence

Memory checks using example, decision-table (per-change).
