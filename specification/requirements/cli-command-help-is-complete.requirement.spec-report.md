---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/command-help-is-complete.requirement.spec.md#every-supported-command-describes-its-invocation-and-purpose"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every supported command describes its invocation and purpose

## Statement

Every supported command shall present help identifying its invocation, purpose, output class, supported operation modes and effects, result meanings, and exact offline schema discovery invocation, the rendered help tree shall list exactly the supported command paths, every authored parameter shall have a description of at most 88 characters excluding generated facts, every authored example shall parse against the registered command grammar with concrete arguments, and a help request shall reply without reading or changing project or user workspace state, even when that state is malformed.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `cli/command-help-is-complete`.

- [`apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts`](<../../apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts>)
- Supersedes `cli/command-help-is-complete-and-alias-free`.

## Evidence

Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.

Memory checks using model, example (per-change).

The registered command tree is where help completeness is decided, and it is reachable in process; the malformed-workspace clause needs a real invocation and is bound evidence at apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts.

A registered-tree walk cannot show what a help request does to a populated workspace; only a real invocation against malformed project and user state shows the reply arriving unchanged and nothing being written.

## Verification

- [Acceptance memory checks in command-help-is-complete.test.ts](<../../apps/cli/src/command-help-is-complete.test.ts>)
- [Additional process checks in help-ignores-workspace-state.e2e.test.ts](<../../apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts>)
- [Additional binary checks in binary-smoke.e2e.test.ts](<../../apps/cli-e2e/src/binary-smoke.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/command-help-is-complete.requirement.spec.md#every-supported-command-describes-its-invocation-and-purpose>)
