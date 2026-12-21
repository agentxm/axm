---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/cache/configuration-failure-prevents-work.requirement.spec.md#unreadable-cache-configuration-prevents-cache-and-registry-work"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unreadable cache configuration prevents cache and registry work

## Statement

When a source for AXM's user cache placement cannot be read, cache operations and remote Registry client creation shall return the configuration failure without substituting a default cache path, modifying cached files, or sending Registry requests.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/cache/configuration-failure-prevents-work`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in cache-configuration-failure-prevents-work.test.ts](<../../packages/supporting/registry-client/src/cache-configuration-failure-prevents-work.test.ts>)

---

[View source](<../../specs/requirements/cli/cache/configuration-failure-prevents-work.requirement.spec.md#unreadable-cache-configuration-prevents-cache-and-registry-work>)
