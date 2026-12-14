# Set up AXM

Help the user get a working AXM executable and a ready workspace. Work in the
project they named. Confirm an ambiguous directory or scope before writing.
Public installation and local setup work signed out. Stop after verifying what
the user requested. An existing installation and workspace may need no changes.

## Before the first AXM command

Tell the user that AXM collects command usage, public skill installs and errors
by default. Do this **before even `axm --version`**. Honor their preference in
every shell or agent process that runs AXM. `AXM_TELEMETRY=1` collects all,
`AXM_TELEMETRY=errors` collects errors only and `AXM_TELEMETRY=0` turns it off.
A nonempty `DO_NOT_TRACK` or `DISABLE_TELEMETRY` turns it off regardless.
Preserve existing overrides.

For example, use `export AXM_TELEMETRY=errors` in a POSIX shell or
`$env:AXM_TELEMETRY = "errors"` in PowerShell. A shell setting lasts for that
session and its children. A GUI launcher may use a different environment.
Installer version probes disable telemetry for those probes only. An assignment
on the downloader side of a pipe does not reach the interpreter. Do not change
profiles, launcher settings, permissions or host configuration without approval.

## 1. Find the executable and its owner

Check the project's tool policy, pins and the shell the user actually runs.
Locate AXM with `command -v axm` on macOS or Linux, `Get-Command axm -All` in
PowerShell or `where axm` in Command Prompt. If missing, check existing managed
installs and custom paths before installing another copy.

- **Found.** Check `axm --version` and the help for the operations this request
  needs, including `axm init --help` for initialization. Reuse a compatible CLI
  even if a newer version exists. If the executable fails, diagnose the selected
  path, permissions and runtime first.
- **Missing.** Install only with authorization. Use the method below that
  matches the user's tool policy. Prefer the standalone installer when there
  is no existing owner or stated preference.
- **Missing a required capability, or the user requested an upgrade.** Respect
  the pin and the existing installer. If supported, use
  `axm upgrade --preview --json` and inspect the owner, target and proposed
  action. Preview does not guarantee package availability. Explain the change
  and get approval before running `axm upgrade` or the owner's update procedure.
  A pin takes precedence over latest. Never silently downgrade, replace the
  owner or bypass a pin with a temporary runner.
- **Blocked.** If ownership is unclear, a pin prevents `init`, the upgrade is
  declined, or a network or package availability check fails, report the cause
  and the smallest next step. Continue only with work the current CLI supports.

| Installation method       | Command                                                               |
| ------------------------- | --------------------------------------------------------------------- |
| macOS or Linux            | `curl -fsSL https://axm.sh/install.sh \| sh`                          |
| Windows PowerShell        | `irm https://axm.sh/install.ps1 \| iex`                               |
| Windows Command Prompt    | `curl -fsSL -o install.cmd https://axm.sh/install.cmd && install.cmd` |
| Homebrew                  | `brew install agentxm/tap/axm`                                        |
| npm with Node.js ≥24.21.0 | `npm install -g axm.sh`                                               |

AXM ships for macOS and glibc Linux (arm64 and x64) and Windows (x64).
Check the [compiled runtime requirements](https://bun.com/docs/installation)
for older CPUs and operating systems. Linux musl has no matching package.
On an unsupported host keep the last working pin and report the compatibility
gap before upgrading.

For npm, check `node --version` and enable optional dependencies. Node's
architecture selects the executable. If the platform package is missing or
mismatched, reinstall the same version with the owning manager. Use
`npm install -g --include=optional axm.sh@<version>` for a global npm install.
Change project pins in the project and specify an exact version for temporary
`npx` runs. Standalone and Homebrew installs work without Node.js.

On macOS the native command accesses Keychain. An older session, a new build
or a different architecture can require approval. If unattended access fails,
see `axm help environment` and preserve the existing session.

Run the Command Prompt download in a temporary directory to
avoid overwriting a file. Honor `AXM_USER_HOME`, `AXM_INSTALL_DIR` and any
approved `AXM_INSTALL_VERSION` for native installers.

After installation or upgrade, check the executable selected in a fresh shell,
its version and the required help again. If PATH is missing the installer’s
reported directory, use its absolute path or the session PATH instructions it
prints. Defaults are `~/.axm/bin` and `%USERPROFILE%\.axm\bin`. For example,
use `export PATH="$HOME/.axm/bin:$PATH"` or
`$env:Path = "$env:USERPROFILE\.axm\bin;" + $env:Path` for those defaults.
For a package manager, check its actual executable directory. Report unresolved
PATH differences. **An executable-only request ends here.**

## 2. Inspect the workspace

Run from the selected project, or use AXM's `-C` option consistently. For a
user workspace, replace `--scope project` with `--scope user` on every scoped
command below and omit `--instructions`. Never switch scopes to work around a
limitation.

```sh
axm init --preview --scope project --json --non-interactive
```

Inspect the outcome, `result.status`, `result.blockedCount` and the artifact
targets in `result.steps`. A zero exit code can still mean a blocked plan or
an unresolved choice. The absence of the lazy `.axm/` directory proves nothing.

- **Blocked or unreadable.** Stop the affected action. Report the conflict,
  invalid settings, incompatible lock or other refusal and its suggested
  recovery. Preserve existing files. Never treat an error as an empty project.
- **Already initialized.** For `already-initialized` with settled settings,
  skip to verification. A fresh clone may still need a sync. Use
  `axm agents add` or `axm agents remove` for an explicit membership change,
  and `axm instructions enable` or `axm instructions disable` to change a
  recorded project policy.
- **Update existing settings.** An unattended first extension install can
  leave instruction management undecided. Complete only that choice. Preserve
  extensions and membership, including an empty list. Omit `--agent`.
- **Create settings.** Review `result.agents`, `result.agentCandidates` and
  `result.scopeSupport`. Project evidence can preselect a project agent.
  Workstation-only detections are suggestions there. If appropriate, propose
  the clearly identified requesting agent. Otherwise ask which agents to
  configure. Never infer membership from an arbitrary environment marker.

## 3. Approve only the required changes

For a project, choose `--instructions AGENTS.md` (the default), a different
source filename, or `--instructions off` to leave instruction files alone.
Enabled management can defer file creation until there is content. Re-preview
the exact choices after any change. For example, for a new Claude Code project:

```sh
axm init --scope project --agent claude-code --instructions AGENTS.md --preview --json --non-interactive
```

Explain which agents and capabilities are supported, project-only, unsupported
or refused. Describe actual changes to settings, lockfile, bundled skill,
agent outputs and Git ignores. Include instruction sources, aliases, migration
or replacement, retained files and warnings. Stop on blockers. Ask for approval
of that plan and explain what remains if declined.

Only after approval, check the CLI's suggested invocation against the plan.
Apply with `--yes`, explicit scope and the same project instruction choice.
For a new unattended workspace, repeat `--agent` for every approved agent.
To intentionally initialize without agents, use interactive confirmation.
`--yes` alone never authorizes `--replace-unrecorded`. Obtain separate explicit
permission and preview that option before replacing any unrecorded file.

```sh
axm init --scope project --agent claude-code --instructions AGENTS.md --yes --json --non-interactive
```

Check the result. Stop on a cancellation, refusal or failed operation.
Initialization preserves recorded decisions on repeat runs.

## 4. Verify and stop

```sh
axm lint --scope project --json
axm sync --scope project --preview --fail-on-change --json
```

Read the findings and distinguish a failed assessment from a successful
preview that found pending work. Review proposed changes, including any
installed Rules or Knowledge waiting for projection. Obtain approval before
applying `axm sync --scope project` to that plan, then repeat both checks in
the selected scope. If lint reports an incompatible declared AXM skill after
an upgrade, follow `result.axmSkillCompatibility.recovery.steps` and
`axm help upgrade`. Approve workspace changes separately. A workspace can
legitimately omit the skill.

Report the selected version, scope, changes, verification and remaining
limitations. If nothing changed, say so. Stop without installing an example,
signing in or promising that a host will activate an extension. For further
requested work, use the installed AXM skill if present and the relevant
version's help.
