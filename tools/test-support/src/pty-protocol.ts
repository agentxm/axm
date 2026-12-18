/** Private wire format for a single Bun driver invocation and its captured terminal output. */
import * as Data from "effect/Data";
import * as Schema from "effect/Schema";

export class PtyDriverError extends Data.TaggedError("PtyDriverError")<{
  readonly message: string;
}> {}

// The terminal and the wire are bounded independently. JSON may repeat action
// frames and expand each control character to an escape sequence.
export const maxTerminalBytes = 4 * 1024 * 1024;
export const maxReportBytes = 32 * 1024 * 1024;
export const settleCapMs = 2_000;

/** Wait until the visible transcript contains `awaiting`. */
const PtyAwaitSchema = Schema.Struct({ awaiting: Schema.String });

/** Write `send` to the terminal, then let the subject's repaint settle. */
const PtySendSchema = Schema.Struct({ send: Schema.String });

const PtyResizeSchema = Schema.Struct({
  resize: Schema.Struct({ columns: Schema.Number, rows: Schema.Number }),
});

const PtyActionSchema = Schema.Union([PtyAwaitSchema, PtySendSchema, PtyResizeSchema]);

const PtyActionOutcomeSchema = Schema.Struct({
  action: PtyActionSchema,
  /** False when a wait failed or a timed script could no longer send input. */
  matched: Schema.Boolean,
  /** Transcript this action produced, with escape sequences removed. */
  emitted: Schema.String,
  /** Exact bytes since the preceding action, for terminal replay. */
  bytes: Schema.String,
});

export type PtyAction = typeof PtyActionSchema.Type;
export type PtyActionOutcome = typeof PtyActionOutcomeSchema.Type;

/** The wire contract between this module and the Bun driver. */
const PtyDriverRequestSchema = Schema.Struct({
  firstInput: Schema.optional(Schema.Struct({ awaiting: Schema.String, send: Schema.String })),
  captureTiming: Schema.optional(Schema.Boolean),
  interruptOnFile: Schema.optional(Schema.String),
  subject: Schema.Struct({
    runtime: Schema.Literals(["binary", "bun-script"] as const),
    path: Schema.String,
  }),
  args: Schema.Array(Schema.String),
  columns: Schema.Number,
  rows: Schema.Number,
  cwd: Schema.String,
  env: Schema.Record(Schema.String, Schema.String),
  actions: Schema.Array(PtyActionSchema),
  awaitTimeoutMs: Schema.Number,
  exitTimeoutMs: Schema.Number,
});

const PtyDriverResultSchema = Schema.Struct({
  timeline: Schema.Array(
    Schema.Struct({
      atMs: Schema.Number,
      // End of the decoded output at this instant, in JS string offsets.
      offset: Schema.Number,
      actionIndex: Schema.optional(Schema.Number),
    }),
  ),
  exitMs: Schema.Number,
  drainMs: Schema.Number,
  interrupted: Schema.Boolean,
  firstByteMs: Schema.optional(Schema.Number),
  firstInputMs: Schema.optional(Schema.Number),
  /** Null when the subject had to be killed for overrunning its budget. */
  exitCode: Schema.NullOr(Schema.Number),
  signal: Schema.NullOr(Schema.Union([Schema.String, Schema.Int])),
  timedOut: Schema.Boolean,
  /** Everything the terminal emitted, escape sequences intact. */
  output: Schema.String,
  actions: Schema.Array(PtyActionOutcomeSchema),
  /** `c_lflag` read from the terminal once the subject had let go of it. */
  localFlags: Schema.Number,
});

export type PtyDriverRequest = typeof PtyDriverRequestSchema.Type;
export type PtyDriverResult = typeof PtyDriverResultSchema.Type;

const RequestJson = Schema.fromJsonString(PtyDriverRequestSchema);
const ResultJson = Schema.fromJsonString(PtyDriverResultSchema);
export const encodePtyDriverRequest = Schema.encodeEffect(RequestJson);
export const decodePtyDriverRequest = Schema.decodeUnknownEffect(RequestJson);
export const encodePtyDriverResult = Schema.encodeEffect(ResultJson);
export const decodePtyDriverResult = Schema.decodeUnknownEffect(ResultJson);

// Enough of the escape grammar to reduce a terminal transcript to its visible
// text. The pattern is built from strings so no line of this file carries a
// control character of its own.
const ESCAPE_SEQUENCE = new RegExp(
  [
    // An OSC string, terminated by BEL or by ST.
    String.raw`\u001B\][\s\S]*?(?:\u0007|\u001B\\)`,
    // A CSI sequence: colour, cursor movement, erase, mode set.
    String.raw`\u001B\[[0-9;?]*[ -/]*[@-~]`,
    // A two-character escape.
    String.raw`\u001B[@-Z\\-_]`,
  ].join("|"),
  "g",
);

export const visibleText = (output: string): string =>
  output.replace(ESCAPE_SEQUENCE, "").replaceAll("\r\n", "\n");
