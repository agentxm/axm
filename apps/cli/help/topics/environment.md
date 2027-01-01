# Environment

AXM environment variables control the current process. They are not workspace
state, are never written to `axm.json`, and do not travel with a
workspace. The reference below lists the supported values and defaults.

Variables classified as **stable automation** are the supported public
contract for scripts, CI, and agents. Variables classified as **internal** are
reserved for AXM development and tests; they may change without notice and
should not be used in external automation.

Set `AXM_USER_HOME` to a non-empty absolute path to select a home for AXM's
user resources. The user workspace lives at `.axm/workspace/` beneath that
home. Restricted file credentials, pending device login, install metadata,
and the default self-managed executable also use the selected home.
Project state remains in the selected project. This setting does not change
the operating-system account or its keychain.

## Native MCP configuration selection

Set `AXM_VSCODE_USER_MCP_CONFIG` to the absolute `mcp.json` path for the
VS Code profile you intend to manage. AXM does not guess an active user profile.
Project configuration stays in `.vscode/mcp.json`. This selects local
configuration only; remote windows and native authentication remain host-owned.

AXM captures `CODEX_HOME`, `CLAUDE_CONFIG_DIR`, `COPILOT_HOME`,
`PI_CODING_AGENT_DIR` and `XDG_CONFIG_HOME` as native configuration-root inputs
when present. Use the same roots when launching the corresponding host.
These selection inputs do not resolve any MCP credential reference.

## Registry credentials

For the effective default Registry, ambient credentials resolve in this
order:

1. a non-empty `AXM_TOKEN` value;
2. the trimmed, non-empty contents of the readable file named by
   `AXM_TOKEN_FILE`;
3. in a GitHub Actions job granted `permissions: id-token: write`, a workload
   token for the job's trusted publisher (see below);
4. the stored credential from `axm login`.

Prefer `AXM_TOKEN_FILE` in automation so the secret does not need to live in
the process environment or command line. Restrict the file to the account that
runs AXM. Diagnostics redact credential values, and ambient credentials are not
persisted as login sessions. `axm token show --plain` writes the effective
token, and nothing else, to stdout. Ambient credentials are presented only to
the default Registry: a `--registry` that names another Registry uses that
Registry's stored session or no credential, while one naming the default by
its source name or an equivalent origin keeps them. Stored sessions are kept
per Registry origin and are never sent to a different scheme, host, or port.
AXM does not follow a redirect from a Registry, so a credential never travels
to wherever a response points. A file Registry has no sign-in, and AXM reads
no token source for it. Configure the durable Registry choice with
`defaultRegistry` and `sources` in settings; see `axm help settings`.

### Saved sessions on macOS

Registry requests can return private results, so they can need your saved
session even when a command also works anonymously. Local help and local
workspace checks need no Keychain access.

The npm command starts the same `axm` executable as a standalone install of
that release and architecture. macOS can ask again after an upgrade, a change
of architecture or a switch from an older Node-based CLI. Check the requesting
application and the installed version before approving. If access is refused
or the item cannot be read, AXM stops and leaves it in place. To try again,
run `axm whoami` in an interactive terminal for the same Registry.

JSON and non-interactive commands cannot request Keychain approval. For
unattended access to the default Registry, use `AXM_TOKEN_FILE` or an
eligible workload identity. CI ignores stored sessions.

## Publishing from GitHub Actions

A GitHub Actions job granted `permissions: id-token: write` can authenticate
without a stored secret. Set `owner` in the project's `axm.json` to the handle
that registered the trusted publisher. AXM uses that handle to identify the
account during token exchange. GitHub gives such a job `ACTIONS_ID_TOKEN_REQUEST_URL`
and `ACTIONS_ID_TOKEN_REQUEST_TOKEN`. When both are set, no explicit token is
supplied, and trusted publishing is enabled, AXM requests an ID token
whose audience is the default Registry's origin, refusing a redirect of that
request, and exchanges it at that Registry for a short-lived workload token. The exchange happens when a command
first needs a credential, such as publishing, `axm whoami`, or `axm token show`, at
most once per invocation; reads that need no credential stay anonymous and ask
for no ID token. From then on the workload token is presented only to the
default Registry origin. The Registry accepts the exchange only when an active
trusted publisher matches the job's repository, workflow file, and
environment; register one in
[web settings](https://agentxm.ai/u/settings/trusted-publishers). The workload
token can do only what that trusted publisher permits, has no refresh token,
and is never retried after the Registry rejects it. `axm whoami` names the
trusted publisher, and `axm token show --plain` writes the workload token.

When the job cannot obtain an ID token, or no trusted publisher accepts it, AXM
fails with `auth_required` and names what to change. A job that holds the
ID-token variables for another purpose and should not use trusted publishing
sets `AXM_TRUSTED_PUBLISHING=0`; an explicit `AXM_TOKEN` or `AXM_TOKEN_FILE`
also takes precedence.

## Creating a token for automation

Create access tokens in [web settings](https://agentxm.ai/u/settings/tokens).
Choose the token's permission and resource restrictions there, then copy its
one-time secret into your automation secret store. A workflow hands that secret
to AXM as `AXM_TOKEN` or through `AXM_TOKEN_FILE`. `axm token list` and
`axm token revoke` remain available in the CLI.

## Startup network behavior

Set `AXM_NO_UPDATE_CHECK=1` to disable informational startup update requests
and notifications in every output and interaction mode. Explicit commands
still perform their required network operations; for example, `axm upgrade`
resolves a release when asked to upgrade. This setting does not disable local
compatibility checks performed by `axm lint`.

## Telemetry

Telemetry is execution policy, not workspace state. AXM does not persist a
conversation choice or shell export. Set `AXM_TELEMETRY=0 axm <command>` for
one POSIX invocation, or `export AXM_TELEMETRY=0` for the current shell and its
children. In PowerShell use `$env:AXM_TELEMETRY = "0"` for the session. To keep
the choice, configure the environment loaded by future shells and by the actual
coding-agent launcher. A GUI-launched agent may not load shell profiles; configure
its launch environment or launch it from the configured shell. AXM does not edit
profiles or host permissions.

Native installer version probes use a child-scoped `AXM_TELEMETRY=0`; later AXM
commands retain the caller's environment. For `curl ... | sh`, an environment
assignment only on `curl` does not propagate to `sh`: export first or attach the
assignment to the interpreter side.

Any nonempty `DO_NOT_TRACK` or
`DISABLE_TELEMETRY` disables telemetry, including `0`, `false`, or whitespace.
Empty standard flags do not disable it. Otherwise:

- `AXM_TELEMETRY=0` or `false` disables telemetry;
- `AXM_TELEMETRY=errors` sends error reports only;
- `AXM_TELEMETRY=1` or `true` enables usage events and error reports; and
- an absent `AXM_TELEMETRY` enables usage and errors by default;
- an explicitly empty or unrecognized value disables telemetry.

Successful fresh skill installs report public coordinates only: a production
Registry publisher binding and extension name, or an unauthenticated GitHub-public
repository and the skill's repository-relative directory. Immutable revision,
project/user scope, install/reinstall kind, and verified target agent IDs accompany
the event. Local, private, unknown-visibility, and unsupported sources are omitted;
repairs and unchanged installs do not count. Caller agent identity is a finite,
best-effort detection result shared with usage and errors; unknown stays unknown.
No account identity or person profile is attached.

An error report describes at most one failure per invocation, the one that
ended it: a stable failure kind and category, whether AXM handled it, when it
occurred, the stage where the invocation ended (bootstrap, configuration,
command, or output), the command name without its arguments, the AXM version,
runtime, platform, and architecture, whether it ran in CI, and random IDs that
correlate the report.
It never includes error messages, stack traces, arguments, file paths,
environment values, or extension content. Successful and cancelled invocations
send no error report.

When telemetry is enabled, AXM creates a random pseudonymous installation ID at
`$AXM_USER_HOME/.axm/telemetry/installation-id` (or the equivalent path under
the platform home). It does not derive this identity from the hostname. If that
file cannot be read or created, AXM sends error reports without an installation
ID, skips usage events, and leaves the file as it is. Each usage
event and error report also receives a fresh event ID so delivery retries can
be deduplicated, and those from one invocation share a random invocation ID.
When a command ends, AXM waits at most 250 ms in total for telemetry delivery,
and not at all when the command is interrupted. CI uses the same defaults and opt-outs, without prompting.

Set `AXM_TELEMETRY_PREVIEW=1` or `true` to see exactly what telemetry would
send. AXM prints each payload to stderr, one line per payload, and sends
nothing. With `--json`, each line is an NDJSON `log` event. Preview obeys
`DO_NOT_TRACK`, `DISABLE_TELEMETRY`, and `AXM_TELEMETRY`: it never enables telemetry by itself and
prints nothing while telemetry is off. Preview starts no GitHub visibility
requests, so Git installs without already-established public evidence are omitted.

```sh
AXM_TELEMETRY=1 AXM_TELEMETRY_PREVIEW=1 axm lint
```

A top-level `telemetry` key in `axm.json` is unrecognized and is
reported by strict workspace linting.

## Interaction and text-output modes

`--non-interactive` guarantees that AXM never opens a prompt. When required
input is missing, the command fails with an actionable error instead. JSON
mode and non-interactive environments, including CI and a non-TTY stdin, apply
the same prompt prohibition.

For command error reports, `--quiet` takes precedence over debug and verbose
requests. Debug takes precedence over verbose. Use `--verbose` or `-v` for
available cause details, and `--debug` for available stack details.
`AXM_VERBOSE=1` or `true` and `AXM_DEBUG=1` or `true` request the same detail
levels. Credential values remain redacted at every level. With JSON output,
quiet mode suppresses progress while preserving results and other diagnostics.

AXM checks each stream separately. Piping stdout keeps results plain even
when stderr can still show a question. `NO_COLOR`, `FORCE_COLOR=0`, and
`TERM=dumb` disable colors and hyperlinks. Forcing color never adds escape
sequences to a pipe. A prompt can still underline the focused choice on a
monochrome terminal. A dumb terminal cannot open a prompt.

Set `AXM_ASCII=1` or `AXM_ASCII=true` for ASCII display symbols. AXM also
uses them with `TERM=dumb` or consistently non-UTF-8 locale settings
(`LC_ALL`, `LC_CTYPE`, `LANG`). Extension names keep their original characters.

On a color terminal, extension headings and milestones include emoji.
Set `AXM_EMOJI=0` to keep colors and text symbols without emoji. Quiet output,
CI, ASCII display, and plain streams omit decorative emoji automatically.

Use `AXM_THEME=dark` or `AXM_THEME=light` to select truecolor text for your
terminal background. For example, try `AXM_THEME=light axm list`.
Use `AXM_THEME=ansi` to keep your terminal's own palette. By default AXM
uses truecolor only with a truecolor signal and a recognized background
in `COLORFGBG`. It never pauses for a terminal query. `FORCE_COLOR=1` and
`FORCE_COLOR=2` limit AXM to ANSI colors. A theme never enables disabled color.

On a capable terminal, a slow install, update, sync or uninstall can show one
moving line on stderr. Set `AXM_NO_ANIMATION=1` for occasional static updates.
Questions still work. Short operations usually show only the result.
Use `--verbose` for phase detail. `--quiet` keeps warnings, required actions
and failures visible. These display settings leave JSON unchanged.

## Variable reference

All `AXM_*` on/off variables use one grammar: `1` or `true` enables, `0` or
`false` disables, and any other value uses the documented default. Values are
case-sensitive. `AXM_TELEMETRY` is a mode selector with the separate vocabulary
shown below. Standard environment inputs retain their own conventions.

| Variable                                   | Classification    | Values and default                                                                                                                   | Effect, precedence, and applicable modes                                                                                                                                                                                                                                                          |
| ------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AXM_TOKEN_FILE`                           | stable automation | Readable file path; unset                                                                                                            | Preferred non-interactive credential. Its trimmed contents take precedence over stored credentials, but follow `AXM_TOKEN`. Applies only to the effective default Registry origin.                                                                                                                |
| `AXM_TOKEN`                                | stable automation | Non-empty token; unset                                                                                                               | Highest-precedence ambient credential for the effective default Registry origin. More exposed than `AXM_TOKEN_FILE`; never log it.                                                                                                                                                                |
| `AXM_TRUSTED_PUBLISHING`                   | stable automation | On/off; enabled by default                                                                                                           | Disabling stops AXM from exchanging a GitHub Actions job's ID token for a workload token, even when the job offers one.                                                                                                                                                                           |
| `AXM_USER_HOME`                            | stable automation | Non-empty home-directory path; platform home when unset                                                                              | Relocates the user workspace and application resources described above; project state remains in the selected project.                                                                                                                                                                            |
| `AXM_NO_UPDATE_CHECK`                      | stable automation | On/off; disabled by default                                                                                                          | Unconditionally disables the informational startup update check in every output and interaction mode.                                                                                                                                                                                             |
| `AXM_TELEMETRY`                            | stable automation | `0`, `false`, `errors`, `1`, or `true`; usage and errors by default                                                                  | Controls telemetry for the current process. Nonempty `DO_NOT_TRACK` or `DISABLE_TELEMETRY` wins. Empty or unrecognized explicit values disable collection.                                                                                                                                        |
| `DO_NOT_TRACK`                             | stable automation | Any nonempty value disables                                                                                                          | Standard opt-out; overrides `AXM_TELEMETRY`.                                                                                                                                                                                                                                                      |
| `DISABLE_TELEMETRY`                        | stable automation | Any nonempty value disables                                                                                                          | Standard opt-out, equal precedence to `DO_NOT_TRACK`.                                                                                                                                                                                                                                             |
| `AXM_TELEMETRY_PREVIEW`                    | stable automation | On/off; disabled by default                                                                                                          | Prints each would-be telemetry payload to stderr and sends nothing. Obeys both standard opt-outs and `AXM_TELEMETRY`; writes nothing while telemetry is off.                                                                                                                                      |
| `AXM_VERBOSE`                              | stable automation | On/off; disabled by default                                                                                                          | Enables verbose diagnostics unless quiet mode is selected. Debug mode takes precedence.                                                                                                                                                                                                           |
| `AXM_DEBUG`                                | stable automation | On/off; disabled by default                                                                                                          | Enables debug diagnostics unless quiet mode is selected; takes precedence over verbose mode.                                                                                                                                                                                                      |
| `AXM_ASCII`                                | stable automation | On/off; disabled by default                                                                                                          | Selects ASCII display symbols in human output while preserving content; JSON mode is unaffected. See locale and terminal inputs above.                                                                                                                                                            |
| `AXM_EMOJI`                                | stable automation | `0` or `false` disables decoration                                                                                                   | Omit decorative emoji without disabling color or text symbols.                                                                                                                                                                                                                                    |
| `AXM_NO_ANIMATION`                         | stable automation | 1 or true enables static updates                                                                                                     | Replace moving progress with occasional observations on eligible terminals.                                                                                                                                                                                                                       |
| `AXM_THEME`                                | stable automation | `dark`, `light`, `ansi` or automatic by default                                                                                      | Select text colors for a terminal background.                                                                                                                                                                                                                                                     |
| `COLORTERM`                                | standard input    | `truecolor` or `24bit`                                                                                                               | Indicates RGB support, as does `FORCE_COLOR=3`.                                                                                                                                                                                                                                                   |
| `COLORFGBG`                                | standard input    | Terminal color indices                                                                                                               | A final index of 0 suggests dark, 7 or 15 light. Other values keep the ANSI palette.                                                                                                                                                                                                              |
| `CI`                                       | standard input    | Nonempty except `0` or case-insensitive `false`; off when unset                                                                      | Disables prompts by default, suppresses progress animation, and affects color and startup update checks. Explicit interactivity flags can override prompt posture.                                                                                                                                |
| `NO_COLOR`                                 | standard input    | Any nonempty value; unset                                                                                                            | Disables color, hyperlinks, and animation on both streams.                                                                                                                                                                                                                                        |
| `FORCE_COLOR`                              | standard input    | Empty or `0` disables; other nonempty values request color                                                                           | Overrides CI color suppression on TTY streams; never colors a pipe or enables animation. `NO_COLOR` and `TERM=dumb` still win.                                                                                                                                                                    |
| `TERM`                                     | standard input    | `dumb`; other values or unset                                                                                                        | `dumb` disables styling and animation and selects ASCII symbols.                                                                                                                                                                                                                                  |
| `LC_ALL`, `LC_CTYPE`, `LANG`               | standard input    | Declared locale names; unset                                                                                                         | If every declared nonempty locale lacks UTF-8, selects ASCII symbols; any UTF-8 declaration preserves Unicode.                                                                                                                                                                                    |
| `CLAUDECODE`, `GEMINI_CLI`, `CURSOR_AGENT` | standard input    | Any nonempty value; unset                                                                                                            | Identifies an agent session and prints a startup update notice before command output rather than after it.                                                                                                                                                                                        |
| `AXM_INSTALL_DIR`                          | stable automation | Absolute directory path; `$AXM_USER_HOME/.axm/bin`                                                                                   | Selects the destination directory used by the public shell and PowerShell installers.                                                                                                                                                                                                             |
| `AXM_INSTALL_VERSION`                      | stable automation | Exact `1.2.3`-style release; automatic selection when unset                                                                          | Selects one immutable release for the public installers without stable-channel discovery.                                                                                                                                                                                                         |
| `AXM_VSCODE_USER_MCP_CONFIG`               | stable automation | Absolute profile `mcp.json` path; unresolved when unset                                                                              | Selects the local VS Code user MCP file. An unset or invalid selection is reported rather than guessed.                                                                                                                                                                                           |
| `AXM_CLAUDE_SKILLS_DIR`                    | internal          | Directory path; agent default when unset                                                                                             | Test/development override for Claude Code's skill directory. An empty override is invalid.                                                                                                                                                                                                        |
| `AXM_GEMINI_CLI_SKILLS_DIR`                | internal          | Directory path; agent default when unset                                                                                             | Test/development override for Gemini CLI's skill directory. An empty override is invalid.                                                                                                                                                                                                         |
| `AXM_INSTALL_BASE_URL`                     | internal          | URL; release-derived URL when unset                                                                                                  | Test/development override for the public installers' artifact base URL.                                                                                                                                                                                                                           |
| `AXM_INSTALL_ENTRYPOINT`                   | internal          | `cmd` or unset                                                                                                                       | PowerShell wrapper hint used only to render shell-appropriate PATH guidance.                                                                                                                                                                                                                      |
| `AXM_TELEMETRY_BASE_URL`                   | internal          | URL; AXM telemetry service                                                                                                           | Test/development override for the telemetry endpoint.                                                                                                                                                                                                                                             |
| `AXM_TRACE`                                | internal          | `1` or `true` enables; disabled by default                                                                                           | Enables local developer tracing for this process. Other values, workspace configuration, product telemetry, and `OTEL_*` inputs cannot activate it. AXM persists no tracing preference.                                                                                                           |
| `AXM_TRACE_DETAIL`                         | internal          | Comma-separated `io`, `parse`, `hash`, `reuse`, `native`, `cache`, `render`; summary mode when unset or empty                        | Selects individual work spans before construction. Both modes record direct owner aggregates as correlated logs; selecting detail does not change work totals. Invalid values leave capture unavailable without changing the product command.                                                     |
| `AXM_TRACE_DETAIL_PHASE`                   | internal          | Optional `resolution`, `planning`, `preview`, `confirmation`, `validation`, `acquisition`, `apply`, `verification`, or `restoration` | Restricts selected detail categories to one operation phase; requires `AXM_TRACE_DETAIL`. Unmatched work remains in aggregates. Invalid selections produce `setup-failed` capture status.                                                                                                         |
| `AXM_TRACE_ENDPOINT`                       | internal          | HTTP(S) loopback URL ending in `/traces`; `http://127.0.0.1:5341/ingest/otlp/v1/traces`                                              | Selects the local OTLP receiver when tracing is enabled; aggregate logs use the paired `/logs` endpoint with the same authority and authentication. Accepts `127.0.0.1`, `[::1]`, or `localhost`; credentials in the URL, query strings, fragments, and invalid or nonlocal URLs disable capture. |
| `AXM_TRACE_API_KEY`                        | internal          | Optional Seq ingestion API key                                                                                                       | Sent only to an admitted local tracing endpoint; never included in spans or receipts.                                                                                                                                                                                                             |
| `AXM_TRACE_RECEIPT`                        | internal          | Optional path to a new JSON file                                                                                                     | Records bounded capture status or completed trace identity, build, timing, and work accounting; no extension content or credentials. An explicit request can report disabled tracing or setup failure. Existing files are never replaced; receipt failures preserve command output and status.    |
| `AXM_TRACE_BUILD_REVISION`                 | internal          | Source execution: 40 lowercase hexadecimal characters or `unknown`; defaults to `unknown`                                            | Supplies source-build provenance without invoking Git inside tracing. The contributor capture workflow supplies it. Compiled executables use embedded provenance.                                                                                                                                 |
| `AXM_TRACE_BUILD_DIRTY`                    | internal          | Source execution: `1` means dirty; otherwise false                                                                                   | Supplies the source worktree state for provenance. Compiled executables use their embedded build state.                                                                                                                                                                                           |

## Where to go next

- `axm help settings` — durable workspace state and recognized settings keys
- `axm help machine-output` — JSON and NDJSON output contracts
- `axm help upgrade` — explicit upgrade selection and execution
- `axm whoami` — inspect current authentication without printing a token
