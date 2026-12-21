---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/tooling/terminal-lab-live-scenarios.requirement.spec.md#the-terminal-lab-runs-the-source-cli-in-disposable-projects-through-exit"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The terminal lab runs the source CLI in disposable projects through exit

## Statement

Named live scenarios shall run the source CLI with isolated project and home state, preserve direct output channels and command outcomes, deliver scripted Ctrl+C as a signal during work or a key to a raw prompt, distinguish completed inspection from failed input or capture, and release temporary resources after success, failure or interruption. Recovery shall reuse the affected project only on explicit selection.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/terminal-lab-live-scenarios`.

- [`tooling/terminal-lab-observations`](<tooling-terminal-lab-observations.requirement.spec-report.md>)

## Evidence

Process checks using example (per-change).

The lab itself runs from source. Child stream routing, real registry traffic, signals, terminal input and cleanup require separate processes and native files.

## Verification

- [Process checks in terminal-lab.e2e.test.ts](<../../apps/cli-e2e/src/terminal-lab.e2e.test.ts>)

---

[View source](<../../specs/requirements/tooling/terminal-lab-live-scenarios.requirement.spec.md#the-terminal-lab-runs-the-source-cli-in-disposable-projects-through-exit>)
