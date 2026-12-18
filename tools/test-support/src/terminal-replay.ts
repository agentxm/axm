/**
 * Headless terminal replay for screen evidence.
 *
 * Stripping escape sequences from captured bytes would count erased text as
 * retained, so the bytes are interpreted by a terminal instead: what comes
 * back is the buffer a person would see, scrollback included, with lines the
 * terminal wrapped joined back into the logical lines that were written.
 */
import { Terminal } from "@xterm/headless";
import * as Effect from "effect/Effect";

/**
 * A scoped terminal of the given size that is disposed when its scope closes.
 * Use positive columns and rows. Emulator construction errors surface as defects.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import { makeTerminalReplay, replayBytes } from "@agentxm/test-support/terminal-replay";
 * Effect.scoped(Effect.gen(function* () {
 *   const screen = yield* makeTerminalReplay({ convertEol: true });
 *   yield* replayBytes(screen, "Ready\n");
 * }));
 * ```
 */
export const makeTerminalReplay = ({
  columns = 80,
  rows = 24,
  convertEol,
}: {
  readonly columns?: number | undefined;
  readonly rows?: number | undefined;
  /**
   * Whether a bare line feed also returns the carriage. In-memory stream
   * doubles bypass the pseudo-terminal's ONLCR translation and need it; bytes
   * captured from a real pseudo-terminal already carry that translation.
   */
  readonly convertEol: boolean;
}) =>
  Effect.acquireRelease(
    Effect.sync(
      () =>
        new Terminal({
          cols: columns,
          rows,
          scrollback: 10_000,
          allowProposedApi: true,
          convertEol,
        }),
    ),
    (terminal) => Effect.sync(() => terminal.dispose()),
  );

/**
 * Interpret bytes, completing once the terminal has parsed all of them.
 * Keep the terminal scope open until the write completes. Emulator errors surface as defects.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import { replayBytes, makeTerminalReplay } from "@agentxm/test-support/terminal-replay";
 * Effect.scoped(Effect.gen(function* () {
 *   const screen = yield* makeTerminalReplay({ convertEol: true });
 *   yield* replayBytes(screen, "Ready\n");
 * }));
 * ```
 */
export const replayBytes = (terminal: Terminal, bytes: string) =>
  Effect.callback<void>((resume) => {
    terminal.write(bytes, () => resume(Effect.void));
  });

/**
 * Change the dimensions for subsequent writes to a live terminal. Use positive columns and
 * rows. Emulator errors surface as defects.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import { resizeTerminal, makeTerminalReplay } from "@agentxm/test-support/terminal-replay";
 * Effect.scoped(Effect.gen(function* () {
 *   const screen = yield* makeTerminalReplay({ convertEol: true });
 *   yield* resizeTerminal(screen, 100, 30);
 * }));
 * ```
 */
export const resizeTerminal = (terminal: Terminal, columns: number, rows: number) =>
  Effect.sync(() => terminal.resize(columns, rows));

/**
 * Retained text without trailing blank space. Join terminal-owned wraps for
 * logical text comparisons, or preserve them to inspect a particular width.
 * Read a live terminal after any pending writes have completed.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import { terminalTranscript, makeTerminalReplay, replayBytes } from "@agentxm/test-support/terminal-replay";
 * Effect.scoped(Effect.gen(function* () {
 *   const screen = yield* makeTerminalReplay({ convertEol: true });
 *   yield* replayBytes(screen, "Ready\n");
 *   return terminalTranscript(screen); // "Ready"
 * }));
 * ```
 */
export const terminalTranscript = (
  terminal: Terminal,
  options?: { readonly preserveWraps: boolean },
): string => {
  const buffer = terminal.buffer.active;
  const lines: Array<string> = [];
  for (let index = 0; index < buffer.length; index += 1) {
    const line = buffer.getLine(index);
    if (line === undefined) continue;
    const content = line.translateToString(true);
    if (!options?.preserveWraps && line.isWrapped && lines.length > 0) {
      lines[lines.length - 1] += content;
    } else lines.push(content);
  }
  return lines.join("\n").trimEnd();
};
