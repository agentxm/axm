---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/uninstall/preview-is-pure.requirement.spec.md#uninstall-preview-describes-the-removal-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Uninstall preview describes the removal without changing any state

## Statement

When an uninstall of any extension type runs in preview mode, it shall not change settings, the lockfile, canonical content, or agent projections; when the request names a desired extension and passes the applicable checks, it shall report the removal it would apply with a previewed outcome; and when it names a target the workspace does not desire, it shall withdraw nothing and still change nothing, settling as a no-op with no unit for a skill, subagent, rule, hook extension, Knowledge bundle, or Pack and as a previewed unit that declares no removal for an MCP connection.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/uninstall/preview-is-pure`.

- [`cli/uninstall/is-idempotent`](<cli-uninstall-is-idempotent.requirement.spec-report.md>)
- Supersedes `cli/hooks/uninstall/preview-is-pure`.

- Supersedes `cli/knowledge/uninstall/preview-is-pure`.
- Supersedes `cli/mcps/uninstall/preview-is-pure`.
- Supersedes `cli/packs/uninstall/preview-is-pure`.
- Supersedes `cli/rules/uninstall/preview-is-pure`.
- Supersedes `cli/skills/uninstall/preview-is-pure`.
- Supersedes `cli/subagents/uninstall/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

The MCP-server row witnesses only that previewing the removal of a server the workspace does not desire writes nothing and declares no removal. It cannot witness that the preview reports the target as absent: the settled candidate carries no absent-versus-desired distinction into the resolution, and the agent output statuses that would carry it are attached by the surface that renders the plan, not by this package. To close this gap, the settled uninstall candidate carries the absent-versus-desired distinction into the resolution for every type, so the row can assert the report as well as the purity.

## Open questions

Whether previewing the removal of a target the workspace does not desire should settle as a no-op for every type, rather than as a previewed unit for an MCP connection, is undecided; the example table records the split as it stands.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/lifecycle/uninstall/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/uninstall/preview-is-pure.requirement.spec.md#uninstall-preview-describes-the-removal-without-changing-any-state>)
