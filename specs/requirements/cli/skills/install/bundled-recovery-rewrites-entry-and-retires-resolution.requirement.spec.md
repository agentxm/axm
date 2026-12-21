---
type: requirement-spec
id: cli_skills_install_bundled-recovery-rewrites-entry-and-retires-resolution
verification:
  - name: "Platform checks in bundled-recovery-rewrites-entry-and-retires-resolution.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/skills/bundled-recovery-rewrites-entry-and-retires-resolution.test.ts
---

# Bundled official-skill recovery rewrites the settings entry to bundled ownership and retires the Registry resolution

## Statement

When the workspace desires the official AXM skill from the Registry, installing the bundled official AXM skill shall rewrite that skill's axm.json entry to bundled workspace-owned content, retire its accepted Registry resolution, materialize the canonical content and the agent projection, leave every other accepted resolution and every other copy of the skill intact, and change nothing when repeated. The installation shall succeed only when the package the rewritten state selects is the bundled release, read back from its installed manifest and entry document, and compatible with the running AXM CLI; otherwise it shall fail and restore the configuration, lock state, and canonical content it found. An unowned native artifact shall be preserved even with --replace-unrecorded; refusal shall name the entry and resolved target, explain missing ownership proof, and direct the owner to preserve content and retire conflicting entries before previewing bundled installation. Owner cleanup shall permit supported recovery without deleting the former target.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/bundled-recovery-rewrites-entry-and-retires-resolution`.

- [`cli/lint/declared-official-skill-must-be-compatible`](../../lint/declared-official-skill-must-be-compatible.requirement.spec.md)

- [`cli/lint/compatibility-result-names-reason-and-recovery`](../../lint/compatibility-result-names-reason-and-recovery.requirement.spec.md)

- `apps/cli-e2e/src/cli-commands/skills/install/command.e2e.ts`
- Supersedes `cli/skills/install/bundled-recovery-converges`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
