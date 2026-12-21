---
type: Decision
status: stable
description: The accepted decision to develop, test, and publish AXM on the Node 24 line, with `engines.node` as the minimum supported runtime, the `@types/node` ceiling on the same line, and a `mise.toml` development pin that may lead the floor within it.
---

# Node runtime floor is Node 24

## Context and forces

`mise.toml` pinned Node `22.23.2` while every package manifest declared
`engines: { "node": ">=22.19.0" }` and the pnpm catalog declared
`@types/node` `26.1.1` — types two majors ahead of the runtime, arrived at by
drift rather than by decision. Four forces bear on the floor:

- **`engines.node` is a published contract, but a narrow one.** Of the five
  documented install paths, only `npm install -g axm.sh` reads it. The install
  script and the Homebrew tap deliver a self-contained compiled binary and
  never consult it. On the npm path Node runs the published
  [launcher](../../../apps/cli/src/npm-launcher.ts) and hosts consumers of
  `axm.sh/runtime`. The launcher selects an exact-version platform dependency.
  The same native executable handles commands and saved sessions across
  package managers and standalone installs for that release and target.
- **The break is warning-level, not a refusal.** npm treats an unsatisfied
  `engines` range as an `EBADENGINE` warning; it fails the install only when
  the user has set `engine-strict=true`. The repository ships no `.npmrc` that
  changes this for consumers.
- **Nothing exercised the declared floor.** Every CI job takes its Node from
  `mise.toml` through the `setup-workspace` composite, and there is no
  Node-version matrix. A floor on an older line than the `mise.toml` pin is a
  claim no test makes and no compiler setting bounds.
- **The types decide what the compiler will admit.** `@types/node` 26 against
  a Node 22 floor lets the compiler accept a `node:` API that the floor does
  not ship. The gap is a correctness hole, not a cosmetic mismatch.

Node 22 entered maintenance; Node 24 is the active LTS line.

## Accepted choice

The [toolchain compatibility rule](../../../specs/rules/toolchain-compatibility.rule.spec.md)
keeps the floor, types and development pin on one Node line.

- Node consumers, including `axm.sh`, declare `engines.node` `>=24.21.0`.
  The native packages contain executables and have no Node engine requirement.
- The pnpm catalog pins `@types/node` on the 24 line, so the
  compiler admits only what the floor ships. The entry is an exact version
  rather than a range because the `overrides:` convergence entry
  `"@types/node@": "catalog:"` refuses anything else.
- `engines.node` is the minimum supported runtime, not the version the
  repository runs. The original development pin matched the floor. The current
  [toolchain](../../../mise.toml) can advance within Node 24 without moving
  the floor, and never sits below it. `check:ci-toolchain` holds every
  `engines.node` to one floor, the pin to that major line at or above the
  floor, and `@types/node` to the same major.
- The exact floor patch is asserted, not tested. Every CI and release
  verification job runs the `mise.toml` patch, so a passing run on a newer
  patch does not prove execution on the exact floor. The types ceiling bounds
  the API surface to the 24 line; nothing bounds it to the floor's patch.
- Runtime declarations remain under manual authority;
  [Dependabot](../../../.github/dependabot.yml) caps `@types/node` at `<25`.
  A change of Node line moves the runtime floor, development pin, and types
  ceiling in one change.

Bun compiles the released binaries. Its `mise.toml` pin moves with release
verification for those binaries.

Accepting authority: maintainer approval through the repository pull-request
workflow.

## Rationale

Putting the floor on the line the repository develops and verifies on is the
arrangement in which the declaration is credible. The alternative preserves
reach for Node 22 npm users, but it does so by keeping a claim about a line
that no CI job runs and by holding `@types/node` down to the 22 line anyway —
paying the types cost without buying a tested guarantee. Declaring `>=24.21.0`
costs a warning on one of five install paths, for users on a runtime that
entered maintenance, and it closes the two-major types gap as a consequence
rather than as separate work.

Within the line the floor and the pin answer different questions. The floor
says which runtimes a consumer may use; raising it narrows that contract. The
pin says which patch contributors and CI run; raising it takes runtime fixes
without changing what consumers are promised. Coupling them would shrink the
supported range on every routine patch update. The cost of decoupling is that
patches between the floor and the pin are covered by the line's compatibility
and the types ceiling rather than by execution.

The stable Effect toolchain refresh set the floor to `24.21.0`, where the
development pin then stood. The pin has since advanced within Node 24.

## Material alternatives

- **Keep `engines: >=22.19.0` and raise only the development runtime.**
  Rejected: it preserves reach, but the floor stays untested unless a Node 22
  CI matrix is added, and `@types/node` must still drop to the 22 line to keep
  the compiler honest. It adds two obligations to buy a guarantee the
  repository would not actually be making.
- **Raise `@types/node` toward the runtime instead of down to the floor.**
  Rejected: the types exist to refuse an API the floor lacks. Any version above
  the floor's line reintroduces the hole this decision closes.

## Consequences

- A user installing through `npm install -g axm.sh` on Node 22 sees an
  `EBADENGINE` warning, and an install fails outright only under
  `engine-strict=true`. The install script and Homebrew paths are unaffected.
- `apps/cli/site-content/setup.md` states the `≥24.21.0` requirement on the
  npm option, so the published guidance and the manifest agree.
- The compiler now refuses `node:` APIs newer than the 24 line. Code written
  against the former `@types/node` 26 surface that relied on such an API fails
  type checking and must be rewritten against the floor.
- Review `mise.toml`, `engines.node`, the `@types/node` catalog entry and
  Dependabot ceiling, release verification, `CONTRIBUTING.md` and `setup.md`
  together when raising the floor. Advancing only the development pin within
  the line touches `mise.toml` alone.
- A working Node runtime alone is insufficient to run the command. The
  [supported targets](../../../packages/supporting/cli-maintenance/src/self-update/domain/platforms.json)
  and the package manager's optional dependency selection determine whether
  the command can run. Importing the JavaScript API needs no executable.
- macOS builds use ad hoc signing. Keeping the executable bytes and filename
  identical across installation methods avoids changing the Keychain caller
  solely because a user switched installers. Upgrades, architecture changes
  and items created by Node can still require approval.

## Supersession and reconsideration

Reconsider when Node 26 becomes the line the
repository develops on, or if evidence appears that a material share of npm
installs come from Node 22 — in which case the reach argument acquires the
weight it does not have today. Reconsider the floor patch during coordinated
toolchain upgrades, and raise it when the repository relies on behavior the
declared floor lacks; the development pin may otherwise lead it within the
line.
