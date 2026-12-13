import * as ConfigProvider from "effect/ConfigProvider";
import { terminalPolicy } from "../screen/output-policy.js";
import * as Stdio from "effect/Stdio";
import { outputSink, Dimensions } from "../screen/streams.js";
/**
 * Real-screen harness for output specifications.
 *
 * The install harness captures rendered documents through a test renderer;
 * the obligations on the bytes AXM writes need the real `Output` layers over
 * recording output streams instead. The recording keeps stdout and stderr in
 * one ordered log, so a specification can assert that one write happened
 * before another across the two channels.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { OperationExitLive, type OperationExit } from "../cli-runtime/operation-exit.js";
import { Output, outputState } from "../screen/index.js";

export interface RecordedWrite {
  readonly channel: "stdout" | "stderr";
  readonly content: string;
}

export interface RecordingStreamOptions {
  readonly stdoutIsTTY?: boolean;
  readonly stderrIsTTY?: boolean;
  readonly columns?: number;
  readonly stdoutColumns?: number;
  readonly rows?: number;
}

export interface RecordingStreams {
  readonly layer: Layer.Layer<Stdio.Stdio>;
  /** Every write in the order the application performed it. */
  readonly log: Array<RecordedWrite>;
  readonly facts: Required<RecordingStreamOptions>;
  /** The concatenated content of one channel, split into lines without the trailing newline. */
  readonly lines: (channel: "stdout" | "stderr") => ReadonlyArray<string>;
}

export const makeRecordingStreams = (options?: RecordingStreamOptions): RecordingStreams => {
  const log: Array<RecordedWrite> = [];
  const facts = {
    stdoutIsTTY: options?.stdoutIsTTY ?? false,
    stderrIsTTY: options?.stderrIsTTY ?? false,
    columns: options?.columns ?? 80,
    stdoutColumns: options?.stdoutColumns ?? options?.columns ?? 80,
    rows: options?.rows ?? 24,
  };
  const record = (channel: "stdout" | "stderr") => (content: string) =>
    Effect.sync(() => void log.push({ channel, content }));
  return {
    log,
    facts,
    lines: (channel) => {
      const content = log
        .filter((entry) => entry.channel === channel)
        .map((entry) => entry.content)
        .join("");
      return content.length === 0 ? [] : content.replace(/\n$/u, "").split("\n");
    },
    layer: Layer.merge(
      Layer.succeed(Dimensions, Effect.succeed(facts)),
      Stdio.layerTest({
        stdoutIsTerminal: Effect.succeed(facts.stdoutIsTTY),
        stderrIsTerminal: Effect.succeed(facts.stderrIsTTY),
        stdout: () => outputSink(record("stdout")),
        stderr: () => outputSink(record("stderr")),
      }),
    ),
  };
};

/** The real machine-output screen writing to the recording streams. */
export const machineScreenLayer = (
  streams: RecordingStreams,
  options?: { readonly quiet?: boolean },
): Layer.Layer<Output | OperationExit> =>
  Layer.merge(
    OperationExitLive,
    Layer.provide(outputState({ machine: true, quiet: options?.quiet === true }), streams.layer),
  );

/**
 * Production formatting and delivery through the recording
 * streams, with the output policy the CLI would derive from the streams'
 * terminal facts and the explicitly supplied environment (empty by default).
 */
export const humanScreenLayer = (
  streams: RecordingStreams,
  options?: { readonly env?: NodeJS.ProcessEnv; readonly quiet?: boolean },
): Layer.Layer<Output | OperationExit> => {
  return Layer.merge(
    OperationExitLive,
    Layer.provide(
      Layer.unwrap(
        Effect.map(
          terminalPolicy.pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromEnvRecord(options?.env ?? {}, { preserveEmptyStrings: true }),
            ),
          ),
          (policy) => outputState({ ...policy, quiet: options?.quiet === true }),
        ),
      ),
      streams.layer,
    ),
  );
};
