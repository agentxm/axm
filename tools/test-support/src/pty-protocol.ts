/** Private wire format for a single Bun driver invocation and its captured terminal output. */
import * as Schema from "effect/Schema";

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
  /** Always true for a write; false when a wait ran out of time. */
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

export const decodePtyDriverRequest = Schema.decodeUnknownSync(PtyDriverRequestSchema);
export const decodePtyDriverResult = Schema.decodeUnknownSync(PtyDriverResultSchema);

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
