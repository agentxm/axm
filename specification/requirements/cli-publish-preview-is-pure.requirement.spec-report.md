---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/preview-is-pure.requirement.spec.md#publish-preview-reports-the-admitted-publication-set-without-distributing-anything"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publish preview reports the admitted publication set without distributing anything

## Statement

When publish runs in preview mode, AXM shall report the admitted publication set or, for a signed-out person, report sign-in as the unmet precondition for the same selection, without contacting the target registry for anything but reads, uploading anything, or changing settings, the lockfile, or authored content.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Which routes accept --preview and refuse --yes is command grammar, asserted over every route by cli/preview-uses-the-canonical-flag rather than per type here.

## Supports

- [Unambiguous revisions](<../jobs/share-a-practice-with-another-team.job.spec-report.md#unambiguous-revisions>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/publish/preview-is-pure`.

- [`cli/publish/publication-gate-is-fixed`](<cli-publish-publication-gate-is-fixed.requirement.spec-report.md>)
- Supersedes `cli/publish/preview-is-pure-and-gate-is-fixed`.

- Supersedes `cli/hooks/publish/preview-is-pure`.
- Supersedes `cli/knowledge/publish/preview-is-pure`.
- Supersedes `cli/mcps/publish/preview-is-pure`.
- Supersedes `cli/packs/publish/preview-is-pure`.
- Supersedes `cli/rules/publish/preview-is-pure`.
- Supersedes `cli/skills/publish/preview-is-pure`.
- Supersedes `cli/subagents/publish/preview-is-pure`.

## Evidence

Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.

Platform checks using example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Acceptance platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/publishing/preview-is-pure.test.ts>)
- [Additional process checks in http-registry.e2e.test.ts](<../../apps/cli-e2e/src/http-registry.e2e.test.ts>)

## Related specifications

**Feature**

- [Publish an authored revision](<../features/publish-an-authored-revision.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/publish/preview-is-pure.requirement.spec.md#publish-preview-reports-the-admitted-publication-set-without-distributing-anything>)
