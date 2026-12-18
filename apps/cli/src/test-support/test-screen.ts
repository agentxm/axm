// @effect-diagnostics unstableApiUsage:off — Standard test services for the pinned Effect CLI.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stdio from "effect/Stdio";
import * as Terminal from "effect/Terminal";
import * as TestTerminal from "effect/testing/TestTerminal";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import type { OperationEvent } from "@agentxm/workspace-kernel/operations";
import { ProgressEventSchema } from "../screen/machine-events.js";
import { outputState } from "../screen/output.js";
import { Dimensions, outputSink } from "../screen/streams.js";
import { OperationExitLive } from "../cli-runtime/operation-exit.js";
import { JsonEnvelopeSchema } from "../cli-runtime/json-envelope.js";

export interface TestScreenState {
  readonly docs: Array<{ channel: "stdout" | "stderr"; doc: string }>;
  readonly results: Array<Extract<typeof JsonEnvelopeSchema.Type, { result: unknown }>>;
  readonly suggestions: Array<SuggestedAction>;
  readonly events: Array<OperationEvent>;
  readonly credentials: string[];
  readonly script: { views: string[]; keys: Array<ReadonlyArray<string>> };
}

export const rendered = (state: TestScreenState) => state.docs.map((entry) => entry.doc).join("");
const decodeEnvelope = Schema.decodeUnknownSync(Schema.fromJsonString(JsonEnvelopeSchema));
const decodeProgress = Schema.decodeUnknownOption(Schema.fromJsonString(ProgressEventSchema));

/** Run the production writers with in-memory Stdio and scripted Effect input. */
export const makeTestScreen = (
  options: { machine?: boolean; interactive?: boolean; quiet?: boolean } = {},
) => {
  const machine = options.machine === true;
  const state: TestScreenState = {
    docs: [],
    results: [],
    suggestions: [],
    events: [],
    credentials: [],
    script: { views: [], keys: [] },
  };
  const layer = Layer.unwrap(
    Effect.gen(function* () {
      const terminal = yield* TestTerminal.make();
      const input = Terminal.make({
        ...terminal,
        readInput: Effect.gen(function* () {
          state.script.views.push("");
          for (const key of state.script.keys.shift() ?? ["enter"]) yield* terminal.inputKey(key);
          // eslint-disable-next-line axm-policy/no-terminal-read-input -- Supply a fresh TestTerminal key sequence for each Prompt.run.
          return yield* terminal.readInput;
        }),
      });
      const stdio = Stdio.layerTest({
        stdoutIsTerminal: Effect.succeed(!machine),
        stderrIsTerminal: Effect.succeed(options.interactive !== false),
        stdout: () =>
          outputSink((content) =>
            Effect.sync(() => {
              if (!machine) {
                state.docs.push({ channel: "stdout", doc: content });
              } else if (!content.startsWith("{")) {
                state.credentials.push(content);
              } else {
                const envelope = decodeEnvelope(content);
                if ("result" in envelope) state.results.push(envelope);
                else state.docs.push({ channel: "stdout", doc: content });
                state.suggestions.push(...(envelope.suggestions ?? []));
              }
            }),
          ),
        stderr: () =>
          outputSink((content) =>
            Effect.sync(() => {
              if (machine) {
                const event = decodeProgress(content);
                if (event._tag === "Some") state.events.push(event.value.event);
                return;
              }
              state.docs.push({ channel: "stderr", doc: content });
              if (state.script.views.length > 0)
                state.script.views[state.script.views.length - 1] += content;
            }),
          ),
      });
      return Layer.provide(
        outputState({ machine, quiet: options.quiet === true }),
        Layer.mergeAll(
          stdio,
          Layer.succeed(Terminal.Terminal, input),
          Layer.succeed(Dimensions, Effect.succeed({ stdoutColumns: 160, columns: 160, rows: 24 })),
        ),
      );
    }),
  );
  return { layer: Layer.merge(layer, OperationExitLive), state };
};
