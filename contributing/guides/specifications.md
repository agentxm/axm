# Change an AXM specification

Start at the [system report](../../specification/axm.system.spec-report.md).
Choose a situation that distinguishes the proposed behavior from the current
one. Follow the relevant goal, job, feature or requirement to its source.
For example, the [public artifact requirement](../../specs/requirements/system/process/public-artifacts-protect-private-context.requirement.spec.md)
identifies the boundary checked by the repository tests.

## Decide what is changing

The dotspec sources on main record accepted intent. Maintainers review changes
to that intent. Preserve stable identities when moving files. Explain
supersession in the successor, preserve the predecessor identity and record the
reason when retiring a decision. Never reuse a retired identifier. Capture
unresolved alternatives under Open questions. Tests and observed behavior
cannot settle an open decision.

## Edit the owning source

Consult `mise exec -- dotspec docs` for the relevant specification type.
Describe the outcome and its scope, including important failure and recovery
cases. Link to the goal or job outcome it supports and the system or component
responsible. Use a named governing source for native contracts. Cite the public
contract when specifying local conformance to another system.

Keep examples that exercise behavior in the owning project's `*.test.ts`
files. Use `*.e2e.test.ts` under `apps/cli-e2e` for CLI process and installation
boundaries. Bind the procedure in `verification` and describe any remaining
limits under Evidence. A change to an example can expose a missing or changed
rule. Review that separately from the test code.

## Check the result

From the repository root, regenerate reports with
`mise exec -- dotspec build` and inspect the resulting navigation. Follow a
link from an affected requirement to its verification procedure and trace
why that behavior matters. Run `pnpm exec nx run axm:check:dotspec` to check
references and freshness. Commit the sources and generated reports together.

Run the [owning test target](../../docs/guides/repository-task-interface.md)
for each changed behavior. Check that the intended cases actually ran on the
right platform and revision. Skipped, stale, filtered or missing results leave
a gap. The report describes what to verify, while the runner records the result.

- Run `pnpm run bench:acceptance` on the Linux reference host to measure the
  [acceptance test budget](../../specs/quality/testability/testability.quality-attribute.spec.md#acceptance-test-budget).
  It runs the owner suites and the isolated performance test before checking
  their JUnit reports. When adding a second test procedure, name the
  measured procedure `Acceptance …` and the other procedures `Additional …`.
- The policy coverage target measures the selection in
  [the policy configuration](../../packages/core/workspace-features/vitest.policy.config.ts).
- `pnpm exec nx run cli-e2e:test:performance` builds the host executable
  before measuring fresh processes on the Linux reference host. The full
  E2E graph runs this measurement separately to avoid competing processes.
- Release verification requires an identified binary and expected version.
  Follow the [release runbook](../../devops/runbooks/release-cli.md) for
  artifact and installation evidence.
