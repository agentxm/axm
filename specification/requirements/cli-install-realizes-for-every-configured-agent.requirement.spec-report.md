---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/realizes-for-every-configured-agent.requirement.spec.md#install-realizes-the-extension-for-every-configured-agent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install realizes the extension for every configured agent

## Statement

When an acquirable extension is installed, AXM shall realize it on every native surface supported for that extension type by the configured agents and on its declared shared surfaces, shall report those physical units before first acquisition without claiming current ownership, and shall report the realized units after apply, as permitted by the workspace's activation and instruction settings; a differing instruction alias AXM has no record of writing shall block the install unless the request carries --replace-unrecorded.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Claude Code and Cursor declare distinct native project skill directories, so two agent locations observe two configured agents beside the shared Skill policy location.

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/realizes-for-every-configured-agent`.

- Supersedes `cli/install/direct-intent-recorded-and-realized`.
- Supersedes `cli/every-type-completes-the-shared-lifecycle`.

## Evidence

Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Acceptance platform checks in realizes-for-every-configured-agent.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/realizes-for-every-configured-agent.test.ts>)
- [Additional process checks in root-install.e2e.test.ts](<../../apps/cli-e2e/src/root-install.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install/realizes-for-every-configured-agent.requirement.spec.md#install-realizes-the-extension-for-every-configured-agent>)
