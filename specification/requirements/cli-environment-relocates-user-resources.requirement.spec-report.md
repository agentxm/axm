---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/environment-relocates-user-resources.requirement.spec.md#the-selected-application-home-contains-user-resources"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The selected application home contains user resources

## Statement

When AXM_USER_HOME is non-empty, AXM shall use that home for its user workspace, restricted-file credentials, pending device login, install metadata, and default self-managed executable without falling back to the platform home for those resources.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/environment-relocates-user-resources`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

- `packages/core/workspace-kernel/src/workspace-state/workspace/paths.test.ts`

- [`packages/supporting/registry-access/src/credentials/credential-store.test.ts`](<../../packages/supporting/registry-access/src/credentials/credential-store.test.ts>)

- [`packages/supporting/registry-access/src/authentication/pending-device-login-store.test.ts`](<../../packages/supporting/registry-access/src/authentication/pending-device-login-store.test.ts>)

- `apps/cli/src/install-meta/install-meta.test.ts`

- [`apps/cli/src/environment-relocates-user-resources.test.ts`](<../../apps/cli/src/environment-relocates-user-resources.test.ts>)

## Evidence

Process checks using example, decision-table (per-change).

Fresh CLI setup invocations establish relocated workspace placement; real credential, pending-login, and install-metadata services read and write disposable homes; the installer control establishes executable placement.

The default executable example runs the actual shell installer only on macOS/Linux and uses a version-answering executable fixture. These examples supply no Windows process evidence for user-workspace, PowerShell/cmd default executable, or install-metadata relocation; direct live-adapter cases do not establish that process population. To close this gap, add equivalent populated platform-versus-application-home process controls for the supported Windows installer shells and built CLI, while retaining actual installed-binary evidence for product startup.

This owner concerns application resources, not the OS keychain. It does not claim that AXM_USER_HOME changes the logged-in operating-system account or keychain namespace. To close this gap, retain that ownership distinction while changes to the application-home implementation are reviewed.

## Open questions

What is the canonical restricted-file credential subdirectory? Earlier environment help named the .axm application home, while current storage uses .config/axm.

Should an empty AXM_USER_HOME use the platform home consistently for credentials and pending login as earlier environment help promised? Their current environment reader preserves an empty string.

Does AXM_USER_HOME also relocate platform-style caches? The cache resolver and its internal witness do so, while earlier environment help said platform caches keep platform locations.

## Verification

- [Process checks in environment-relocates-user-resources.e2e.test.ts](<../../apps/cli-e2e/src/environment-relocates-user-resources.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/environment-relocates-user-resources.requirement.spec.md#the-selected-application-home-contains-user-resources>)
