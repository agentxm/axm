---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/projection-currency-follows-state-authority.requirement.spec.md#generated-document-currency-follows-authoritative-inputs-not-rendered-bytes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Generated document currency follows authoritative inputs, not rendered bytes

## Statement

Reconciliation shall judge a generated document current by its authoritative inputs and generation record rather than its rendered bytes, preserving body rewrites while inputs are unchanged and regenerating when inputs change or the generated document is missing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/projection-currency-follows-state-authority`.

- [`packages/core/workspace-features/src/configuration/instructions/instruction-copy-currency.test.ts`](<../../packages/core/workspace-features/src/configuration/instructions/instruction-copy-currency.test.ts>)

## Evidence

Runs a real Markdown formatter between projection and the packaged CLI, then proves both lint views, sync, and reinstall preserve the formatted bytes.

Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.

Platform checks using decision-table, example (per-change).

Reconciliation is what judges currency; running it over a real workspace shows exactly which bytes it leaves alone and which it regenerates.

The supporting lint cross-check — that a rewritten managed body produces no `workspace/projection-ownership-valid` finding — is not exercised here: a reconciliation cannot import the lint feature, and lint cannot produce a validly generated document without running one. The reconciliation side of the same fact is exercised: the rewritten body is reported as nothing to reconcile. To close this gap, `@agentxm/workspace-features/linting` gains a test that runs its ownership rule over a generated document whose body was rewritten and whose marker and generation record are intact.

The direct instruction-management copy rows run beside their owner in `packages/core/workspace-features/src/configuration/instructions/instruction-copy-currency.test.ts`. The authored Rule/Knowledge rows here cover contributor currency, read-only inventory, and sync recovery; the Rule row also checks declared dependent-copy updates, while initial Rule/Knowledge/Hook-fallback previews and Rule withdrawal exercise prospective sources and retained authored prose. Unrelated nested copies remain unchanged. These fixtures inject symlink-creation refusal; they do not establish Windows permissions, native symlink probing, or Windows filesystem behavior. The dedicated Windows instruction suite supplies that evidence separately. To close this gap, retain the same instruction-copy currency observations through real symlink-unavailable environments on each supported platform, alongside separately attributable Windows execution.

## Verification

- [Acceptance platform checks in projection-currency-follows-state-authority.test.ts](<../../packages/core/workspace-features/src/sync/projection-currency-follows-state-authority.test.ts>)
- [Additional process checks in packs.e2e.test.ts](<../../apps/cli-e2e/src/packs.e2e.test.ts>)
- [Additional process checks in projection-currency.e2e.test.ts](<../../apps/cli-e2e/src/projection-currency.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/projection-currency-follows-state-authority.requirement.spec.md#generated-document-currency-follows-authoritative-inputs-not-rendered-bytes>)
