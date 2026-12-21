---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/credentials-follow-explicit-source-precedence.requirement.spec.md#explicit-token-sources-take-precedence-over-saved-sessions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explicit token sources take precedence over saved sessions

## Statement

For commands using the settings-selected default Registry, AXM shall use a nonempty AXM_TOKEN before AXM_TOKEN_FILE, a valid token file before a GitHub Actions identity exchanged for a workload token, and that identity before saved Registry credentials, refusing an unreadable or empty selected token file instead of silently using another source; a Registry selected in place of the default shall use only its own saved credentials. A GitHub Actions identity is offered when both ACTIONS_ID_TOKEN_REQUEST_URL and ACTIONS_ID_TOKEN_REQUEST_TOKEN are nonempty and AXM_TRUSTED_PUBLISHING is neither 0 nor false.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/credentials-follow-explicit-source-precedence`.

- [`packages/supporting/registry-access/src/credentials/token-resolution.ts`](<../../packages/supporting/registry-access/src/credentials/token-resolution.ts>)

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

## Evidence

This Vitest entrypoint executes the imported cli-commands/auth/token/token.e2e.ts scenarios through real CLI processes. They observe raw/JSON token stdout. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Platform checks using example (per-change).

Production credential selection reads real token files under temporary directories; controlled environment, workload and saved-session ports establish precedence without host credentials.

## Verification

- [Acceptance platform checks in credentials-follow-explicit-source-precedence.test.ts](<../../packages/supporting/registry-access/src/credentials/credentials-follow-explicit-source-precedence.test.ts>)
- [Additional process checks in auth.e2e.test.ts](<../../apps/cli-e2e/src/auth.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/credentials-follow-explicit-source-precedence.requirement.spec.md#explicit-token-sources-take-precedence-over-saved-sessions>)
