---
type: requirement-spec
id: cli_publish_preview-is-pure
verification:
  - name: "Acceptance platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/preview-is-pure.test.ts
  - name: "Additional process checks in http-registry.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/http-registry.e2e.test.ts
---

# Publish preview reports the admitted publication set without distributing anything

## Statement

When publish runs in preview mode, AXM shall report the admitted publication set or, for a signed-out person, report sign-in as the unmet precondition for the same selection, without contacting the target registry for anything but reads, uploading anything, or changing settings, the lockfile, or authored content.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Which routes accept --preview and refuse --yes is command grammar, asserted over every route by cli/preview-uses-the-canonical-flag rather than per type here.

## Supports

- [Unambiguous revisions](../../../jobs/equip.job.spec.md#unambiguous-revisions)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/publish/preview-is-pure`.

- [`cli/publish/publication-gate-is-fixed`](publication-gate-is-fixed.requirement.spec.md)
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
