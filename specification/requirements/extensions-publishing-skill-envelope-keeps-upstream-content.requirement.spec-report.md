---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/publishing/skill-envelope-keeps-upstream-content.requirement.spec.md#skill-publication-separates-publisher-identity-from-unchanged-upstream-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill publication separates publisher identity from unchanged upstream content

## Statement

Skill distribution admission shall validate publisher identity and version in the package envelope independently of the upstream SKILL.md display name and metadata, require the skill payload, and return the submitted archive unchanged; cosmetic authoring conformance shall not be an ingest requirement. Contained relative links, including cycles, shall remain payload; escaping links and ambiguous extraction topology shall be refused.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extensions/publishing/skill-envelope-keeps-upstream-content`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in skill-envelope-keeps-upstream-content.test.ts](<../../packages/core/extension-content/src/packaging/skill-envelope-keeps-upstream-content.test.ts>)

---

[View source](<../../specs/requirements/extensions/publishing/skill-envelope-keeps-upstream-content.requirement.spec.md#skill-publication-separates-publisher-identity-from-unchanged-upstream-content>)
