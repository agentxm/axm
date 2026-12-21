# Review the CLI in a terminal

From the repository root, run `pnpm run lab`. Type to filter, move with the
arrow keys and press Enter. Choose **Run install-retry**. The picker prepares a
disposable project, shows the command and hands the terminal to AXM.
Watch the first message while you wait. Is the command
working, retrying or waiting for you?

## Try a real command

Use **Repeat fresh** for another cold run, **Change output mode** to compare
detail, or **Inspect fresh** for a scripted terminal run (separate pipes for
JSON or hosts without PTY support). **Run live** hands back the real terminal.

`pnpm run lab scenario` lists the commands and fixture conditions. Each
case launches the current source entry with Bun in a separate process.
The project, home, temporary storage, cache and executable search path
are disposable. The empty search path for agent tools makes detection
repeatable. Registry cases publish local test skills from a separate
producer to an ephemeral loopback registry. Setup finishes before faults
are armed and command timing begins.

| Scenario                          | Condition to look for                                                                                                         |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `install-retry`                   | One failed extension check (503), followed by the CLI's own retry.                                                            |
| `install-slow`                    | A 2.6 second hold on the first metadata response.                                                                             |
| `install-steady`, `install-stall` | The same cold archive over six seconds. Compare ten regular writes with a four second pause near 60%.                         |
| `workspace-busy`                  | A separate holder acquires the actual workspace transition for 4.5 seconds before releasing it.                               |
| `sync-partial`                    | Content for triage is denied. Look for review in the native skills directory and inspect the lock.                            |
| `sync-interrupt`                  | The server holds the triage archive. Two seconds after the request arrives the lab sends SIGINT. Check for protected changes. |

In the picker, after either failed sync choose **Recover here**. The lab
restores access and shows the next command. The second sync uses the same
project, home, cache and registry. Compare the added native paths with the
first run. **Back** skips recovery. A fresh repeat starts from scratch.

### Try a blind comparison

Choose **Compare transfers · blind** or run `pnpm --silent run lab compare`
with all three streams attached to a terminal. Try it again with
`--ascii --plain`. Each pair runs two fresh source installs in random
order. Before answering, note which extension AXM fetched, what changed
during each wait and whether you would intervene. Pick **Couldn't tell**
when the output alone was inconclusive. After your answer the lab reveals
the largest gap between server writes for each run. It checks both
schedules and matching archive digests. A server write and a client
measurement can arrive at different times.

For a static view of three synthetic checkpoints, use
`pnpm run lab gallery --name ref-midflight--transfer --size 40`.
Then inspect a named live run or change the width mid-transfer.

```sh
pnpm --silent run lab scenario install-stall --inspect tty --size 40x12 --frames
pnpm --silent run lab scenario install-steady --inspect tty --size 40x12 --frames --steps 'await:Fetching,size:80x24'
```

The first activity line identifies the task. Compare two amounts for the
same download. **Still at** reports the last observed value. **Moving
again** requires an increase. Neither line predicts a timeout. In a retry,
look for the scheduled delay and next attempt once. A lock wait should
name the owner once. After a failed or interrupted sync, read stdout on
its own. Can you identify what changed, what needs attention and what
would make the next command useful? Confirm that the protected paths agree.

### Compare three destinations

```sh
pnpm --silent run lab scenario install-retry
pnpm --silent run lab scenario install-retry -- --quiet
pnpm --silent run lab scenario install-retry -- --verbose
pnpm --silent run lab scenario install-retry -- --json >result.json 2>events.jsonl
pnpm --silent run lab scenario install-retry --inspect pipes -- --json
pnpm --silent run lab scenario install-steady --inspect tty --size 80x24
pnpm --silent run lab scenario install-stall --inspect tty --size 80x24
pnpm --silent run lab scenario init --inspect tty --size 40x12 --frames --steps 'await:Select agents,size:80x24,ctrl+c'
```

- **Direct** inherits stdin, stdout and stderr. Use `pnpm --silent` to suppress
  pnpm's banner. The lab adds no headers or summaries. Redirect stdout alone
  to check whether the prompt still works on stderr. Pass only `--quiet`,
  `--verbose`, `--debug`, `--json` and `--non-interactive` after `--`.
- **TTY inspection** on macOS and Linux combines both streams in a real
  pseudo-terminal. Review the final screen and retained scrollback. Add
  `--frames` for intermediate changes. Interactive cases default to waiting
  for the first selection and sending Ctrl+C. Supply `--steps` to drive a
  different path. A matched wait means text arrived. A sent key alone cannot
  establish acceptance. Check subsequent output, status and files.
  During work, `ctrl+c` sends SIGINT to the direct child when the terminal
  has signal processing enabled. A raw prompt receives the key byte.
  The PTY has no shell foreground group and does not simulate a shell's
  signal forwarding or echo.
- **Pipe inspection** closes stdin and drains both streams concurrently. Each
  stream keeps its order. Arrival times across pipes cannot prove write order.
  JSON checks parse one stdout document and individual stderr lines. The
  inspection report itself is human-readable.

### Read the evidence

Compare first bytes with visible text, the longest gap between changes and
the final silence before exit. TTY timing tracks text and wrapping at each read, including scripted pauses.
It can miss changes in color alone or multiple redraws within one read.
Pipe timings measure data arrival. A completely silent command has
one interval. Server write offsets start at the archive response and show
what the server sent. They cannot prove when AXM read it. Compare the
archive digest, size, terminal dimensions and output flags across runs.

The fixture reports observed traffic separately from the command outcome.
A missed condition or unconfirmed wait limits what you can conclude. For
example, a live picker run inherits the terminal and cannot inspect its
output to prove contention. Use TTY inspection to see the holder's name.
Protected paths show additions, modifications and removals. The package
tree is summarized. A preview should leave the protected snapshot unchanged.

A complete one-shot run returns the child status, including expected errors
and the conventional 128 plus signal number for signal termination.
Unmatched steps, capture limits and deadlines indicate incomplete evidence
and fail the lab run. Each scripted wait has ten seconds. The exit budget
after the script and the pipe inspection budget are each 45 seconds.
Use `--watch` on a named scenario to queue a fresh run after an edit.
The previous fixture closes before the rerun starts. Source timings help
compare experiences. Use the [performance workflow](../../specs/quality/performance/performance.quality-attribute.spec.md)
for release measurements.

### Explore local cases

| To check   | Run after `pnpm run lab scenario`                   | Look for                                                                         |
| ---------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Discovery  | `help`, `command-help`, `version`, `usage-error`    | Usage, examples and correction for a mistyped flag                               |
| Initialize | `init`, `init-preview`, `init-unattended`           | Agent selection, confirmation and missing input                                  |
| Selection  | `first-install`, `install`                          | First use versus an existing project                                             |
| Recovery   | `first-install-failed`, `first-install-partial`     | Setup persists, the existing skill survives and successful installs stand        |
| Results    | `preview`, `apply`, `empty`, `no-change`, `current` | Compare an empty project with installed skills already at their current versions |
| Detail     | `quiet`, `verbose`, `error`, `debug`                | A short success, detailed work, failure and recovery                             |
| Automation | `json`, `quiet-json`, `json-error`                  | One stdout document and separate stderr diagnostics                              |

On first use, submit an empty agent selection and inspect the next question
about project instructions. Repeat with an agent selected. In the recovery scenarios a pre-existing
skill at `.agents/skills/review` blocks one install. Compare the outcome when a
second skill can still install.

Try `pnpm run lab scenario apply --ascii --plain` and
`pnpm run lab scenario apply | cat`. Use a short terminal for `init`. Cancel
once with Ctrl+C, then repeat and submit. Redirect stdout and check that you
can still answer questions on stderr. To inspect just the machine document,
run `pnpm --silent run lab scenario json 2>/dev/null`.

For commands outside the presets, run the source CLI directly. Start with
`pnpm run axm update --help`. To inspect a project you prepared yourself,
use `pnpm run axm -C /path/to/project update --preview`. This uses your
own home and project settings.

## Inspect a saved result

Run `pnpm run lab view ref-update--warnings-normal --watch`. Resize the pane
and compare the changed extensions, migration commands and release age
exceptions. Check 40, 80 and 120 columns. Use
`pnpm run lab gallery --name ref-update--warnings-normal --size 80` to print a
single width without the viewer. Run `pnpm run lab list` for every fixture.
Compare the quiet and verbose variants with `ref-update--partial` and
inspect `width-keep--long-names` to check full publisher identities.

Use `a-read--extension-families` for all seven identities and repeated pack
relationships. Compare it with `a-read--inventory-table` for a warning and
`ref-publish--settled` and `ref-publish--partial` for different outcomes.
On a color terminal, try these at 40, 80, 120 and 160 columns.

```sh
AXM_THEME=dark pnpm run lab gallery --name a-read--extension-families --size 80
AXM_THEME=light pnpm run lab gallery --name a-read--extension-families --size 80
AXM_THEME=ansi AXM_EMOJI=0 pnpm run lab gallery --name a-read--extension-families --size 80
pnpm run lab gallery --name a-read--extension-families --size 80 --plain --ascii
```

Check each truecolor palette against the matching terminal background. For
interactive setup, `lab run` replays the visible cells of the child terminal.
Repeat with `--plain` or `--ascii` before the argument separator to compare
line breaks and selection controls.

| Key               | Action                                |
| ----------------- | ------------------------------------- |
| Left, right       | Step through widths that fit the pane |
| Up, down, Page Up | Scroll a long result                  |
| n, p              | Next or previous example              |
| a, c              | Toggle ASCII and color                |
| q                 | Leave the viewer                      |

## Exercise a question or a wait

- `pnpm run lab ask --help` lists the question samples. Run
  `pnpm run lab ask toolkit --steps 'down*2,space,enter' --frames --plain`
  to inspect each step of an Effect prompt.
- `pnpm run lab run --size 80x24 --frames --steps 'await:Select agents,ctrl+c' -- init`
  drives the source CLI in a pseudo-terminal. Check that cancellation leaves
  the context readable and the terminal usable. This ad hoc runner waits
  1.5 seconds after scripted input and labels early stops as partial captures.
  It inherits your environment. Use a named scenario for isolated review
  through exit.

## Replay synthetic work and captured events

Run `pnpm run lab play` to list replay types and estimated durations.
The eight examples below are synthetic timelines. Captured logs use
artificial spacing. Replays exercise the progress renderer and bypass
command startup, request policy, prompts, final results and writes.
Only `play` supports `--speed`.
Start with `pnpm run lab play stalled-work` in a terminal. Compare it with
`pnpm run lab play measurable-progress`. Can you tell when the download stops
advancing? Both send timed lifecycle events through the current CLI output
code without touching a workspace or contacting a registry.

| Example               | What happens at normal speed                                    |
| --------------------- | --------------------------------------------------------------- |
| `fast-success`        | A download finishes in 300 ms.                                  |
| `slow-startup`        | Five seconds pass before the first work item starts.            |
| `unknown-duration`    | Validation runs for 20 seconds without a known total.           |
| `measurable-progress` | A download reports bytes every second for 30 seconds.           |
| `stalled-work`        | A download pauses at 60% for 15 seconds, then finishes.         |
| `retry`               | A registry timeout triggers a three-second wait and a retry.    |
| `contention`          | An install waits eight seconds for another workspace operation. |
| `partial-failure`     | One of three overlapping updates fails while another continues. |

Use `pnpm run lab play retry --speed 0.25` to stretch the gaps between events
or `--speed 4` to shorten them. Only the events change pace. The screen uses
real time, so speeding up a replay can hide progress that appears at normal
speed. Keep stderr attached to a capable terminal to see activity. The human
observer can show one transient stderr line after 500 ms, refreshing at most
eight times per second. Watch a measured transfer hold for two seconds, then
increase. Inspect intermediate frames before the result clears the line.
With AXM_NO_ANIMATION=1, the static observer checks around 1.5, 4.5, 10.5 and 22.5 seconds after it starts.
These are opportunities, so a question, a wait or an unchanged task can
leave a gap. One later elapsed reminder is enough for unmeasured work.
A resumed measurement can appear between checks. The schedule ends
after four checks. It never delays a fast result. `install-apply` contains
two operations with separate clocks. The lab's setup and process startup
precede the first operation clock.
Use `--watch` to replay after source edits. Replays show progress and the
recorded outcome. For full results, try `pnpm run lab scenario apply` or
`pnpm run lab view ref-update--partial`.

## Add and review examples

1. Run `pnpm run lab new apps/cli/src/root/<command>/view.ts`. Supply realistic
   data to the feature view in the new `view.gallery.ts`. For a new interactive
   command path, add a local case in `apps/cli/scripts/lab/scenarios.ts`.
2. Inspect a saved result with `pnpm run lab view <fixture> --watch`.
   Record its snapshots with `pnpm run lab accept <fixture>`.
3. Read the before and after with `pnpm run lab review --base HEAD`.
   Check every change against [Terminal design](../../docs/architecture/commands/terminal-design.md).
4. Run `pnpm exec nx run cli:test:screen` for the gallery and terminal checks,
   then `pnpm exec nx run cli:test`. Use the interactive terminal end-to-end
   tests for cursor restoration, approval and cancellation in a real process.
