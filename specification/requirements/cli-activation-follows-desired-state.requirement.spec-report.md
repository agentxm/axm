---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/activation-follows-desired-state.requirement.spec.md#activation-preserves-leaf-content-and-realizes-pack-dependency-routes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Activation preserves leaf content and realizes Pack dependency routes

## Statement

When a desired leaf extension is disabled or enabled, including one reached only through a Pack, AXM shall record an activation preference that takes precedence over inherited activation, realize its resulting agent surfaces, and preserve its canonical content and accepted resolution; Pack activation shall preserve the Pack itself while realizing or withdrawing its dependency route, retiring exclusively unreachable acquired members when no retained native registrations reference their code, and retaining members reached elsewhere or needed by native references, and enabling a Pack whose member would have an effective constraint no version satisfies shall change nothing and report that conflict; enabling a Subagent with configured targets shall require at least one compatible native implementation, report unsupported targets without a role-Skill fallback, and preserve separately authored Skills; re-enabling a Skill shall restore its entry document byte for byte for every agent surface, whichever entry-document format the Skill was authored in. Activation shall preserve present acquired drift, refuse to enable it, and direct restoration through explicit install; a missing acquired Pack manifest shall not prevent unrelated activation when accepted dependencies establish its graph.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/activation-follows-desired-state`.

## Evidence

Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Acceptance platform checks in activation-follows-desired-state.test.ts](<../../packages/core/workspace-features/src/lifecycle/activation/activation-follows-desired-state.test.ts>)
- [Additional process checks in activation-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/activation-follows-desired-state.requirement.spec.md#activation-preserves-leaf-content-and-realizes-pack-dependency-routes>)
