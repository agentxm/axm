---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/reads-carry-the-invocations-credential.requirement.spec.md#a-read-carries-the-credential-the-invocation-holds"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A read carries the credential the invocation holds

## Statement

When an invocation reads from a Registry, AXM shall present the credential it holds — so a signed-in person sees what their permissions allow, including their own private extensions — shall read anonymously when it holds none rather than refusing, shall fail the read with the reason, sending nothing, when a credential source it was pointed at — configuration, a token file, or the credential store — cannot be read or decoded, shall treat a read the Registry rejects for its credential exactly as a rejected write — renewing a stored session once and retrying, and otherwise keeping the rejection rather than reading anonymously — and shall leave a credential the caller set on the request exactly as the caller set it.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/reads-carry-the-invocations-credential`.

- [`packages/supporting/registry-access/src/adapters/request-authorization.ts`](<../../packages/supporting/registry-access/src/adapters/request-authorization.ts>)

## Evidence

Platform checks using example (per-change).

The live credential adapter reads real isolated files so malformed and unreadable persisted credentials cannot become anonymous requests.

A real invocation and HTTP journal show that an unreadable credential stops discovery before dispatch and a rejected read follows the same renewal as a rejected write.

## Verification

- [Acceptance platform checks in reads-carry-the-invocations-credential.test.ts](<../../packages/supporting/registry-access/src/adapters/reads-carry-the-invocations-credential.test.ts>)
- [Additional process checks in rejected-read-credential.e2e.test.ts](<../../apps/cli-e2e/src/rejected-read-credential.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/reads-carry-the-invocations-credential.requirement.spec.md#a-read-carries-the-credential-the-invocation-holds>)
