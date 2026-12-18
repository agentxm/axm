# Review the CLI in a terminal

From the repository root, run `pnpm run lab`. Type to filter, move with the
arrow keys and press Enter. The picker brings together real commands, individual
questions, lifecycle recordings and saved examples. Start with a real command for behavior and use a
saved example for states that need a registry response or a failure.

## Try a real command

`pnpm run lab scenario` lists the scenarios and their arguments. Each run
starts the CLI from source in a disposable project with its own home. The
install examples use two local skills. The launcher shows the command and
child exit code on stderr, including expected failures.

| To check   | Run after `pnpm run lab scenario`                   | Look for                                                                         |
| ---------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Discovery  | `help`, `command-help`, `version`, `usage-error`    | Usage, examples and correction for a mistyped flag                               |
| Initialize | `init`, `init-preview`, `init-unattended`           | Agent selection, confirmation and missing input                                  |
| Selection  | `first-install`, `install`                          | First use versus an existing project                                             |
| Recovery   | `first-install-failed`, `first-install-partial`     | Setup persists, the existing skill survives and successful installs stand        |
| Results    | `preview`, `apply`, `empty`, `no-change`, `current` | Compare an empty project with installed skills already at their current versions |
| Detail     | `quiet`, `verbose`, `error`, `debug`                | A short success, detailed work, failure and recovery                             |
| Automation | `json`, `quiet-json`, `json-error`                  | One stdout document and separate stderr diagnostics                              |

On first use, submit an empty agent selection and check that Enter declines
initialization. Repeat with an agent selected. In the recovery scenarios a pre-existing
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
- `pnpm run lab play` lists recorded operations. Use
  `pnpm run lab play <recording> --speed 0.25` to replay lifecycle events
  through the current output code. Each recording identifies its operations,
  modes and recorded outcomes. Replays have no live workspace or registry.
  Use the linked result example to inspect recovery details.
- `pnpm run lab run --size 80x24 --frames --steps 'await:Select agents,ctrl+c' -- init`
  drives the source CLI in a pseudo-terminal. Check that cancellation leaves
  the context readable and the terminal usable.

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
