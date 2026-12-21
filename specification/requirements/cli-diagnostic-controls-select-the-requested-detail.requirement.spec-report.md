---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/diagnostic-controls-select-the-requested-detail.requirement.spec.md#quiet-takes-precedence-over-debug-and-verbose-diagnostics"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Quiet takes precedence over debug and verbose diagnostics

## Statement

For human error diagnostics produced after command flags have been parsed and the command runtime initialized, AXM shall select quiet before debug before verbose before ordinary detail, with --quiet or -q requesting quiet, --debug or AXM_DEBUG requesting debug, --verbose, -v, or AXM_VERBOSE requesting verbose, and only the environment values 1 and true enabling those requests.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/diagnostic-controls-select-the-requested-detail`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

- [`apps/cli/src/cli-flags/index.ts`](<../../apps/cli/src/cli-flags/index.ts>)

- [`apps/cli/src/runtime.ts`](<../../apps/cli/src/runtime.ts>)

- [`apps/cli/src/cli-runtime/runtime-envelope.ts`](<../../apps/cli/src/cli-runtime/runtime-envelope.ts>)

- `apps/cli/src/app-error/render.test.ts`

- [`apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts`](<../../apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts>)

## Evidence

Memory checks using decision-table, example (per-change).

The registered parser decides which flag spellings a command admits, and the production verbosity resolver decides which detail a parsed request selects; both are reachable in process, and the built-CLI rendering of that detail is bound evidence at apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts.

Only a real process shows the selected detail reaching rendered stderr: the built CLI parses the global flags itself, reads the environment it was given, and renders cause and stack through the production error screen.

These examples distinguish detail levels through the resolver and one production settings-error path. They do not prescribe exact cause text, stack frames, log messages, logger severity names, or every flag and environment combination. To close this gap, add distinct producer or combination evidence when a reviewed source reveals behavior not distinguished by these examples.

## Open questions

What diagnostic selection is promised for failures before parsed command runtime initialization, including raw arguments after -- and parser failures?

## Verification

- [Acceptance memory checks in diagnostic-controls-select-the-requested-detail.test.ts](<../../apps/cli/src/cli-flags/diagnostic-controls-select-the-requested-detail.test.ts>)
- [Additional process checks in diagnostic-controls-select-the-requested-detail.e2e.test.ts](<../../apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/diagnostic-controls-select-the-requested-detail.requirement.spec.md#quiet-takes-precedence-over-debug-and-verbose-diagnostics>)
