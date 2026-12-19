/**
 * Guards repository documentation against command and flag renames: every
 * `axm …` invocation written as code in tracked Markdown must name a command
 * path and flags that the registered command tree actually accepts.
 *
 * The command tree comes from the committed command reference, which
 * `cli/reference-asset-reflects-command-tree` holds equal to the registered
 * commands. Reading it keeps this check out of the CLI project, so a
 * documentation edit does not make the CLI and its end-to-end suite affected.
 */

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";

const repoRoot = resolve(import.meta.dirname, "..");
const cliRoot = resolve(repoRoot, "apps/cli");

const FlagReference = Schema.Struct({
  name: Schema.String,
  aliases: Schema.Array(Schema.String),
  type: Schema.String,
});

/** The part of each command-reference entry this check reads. */
interface CommandReference {
  readonly name: string;
  readonly aliases: ReadonlyArray<string>;
  readonly options: ReadonlyArray<typeof FlagReference.Type>;
  readonly globalOptions: ReadonlyArray<typeof FlagReference.Type>;
  readonly subcommands: ReadonlyArray<CommandReference>;
}

const CommandReference: Schema.Codec<CommandReference> = Schema.Struct({
  name: Schema.String,
  aliases: Schema.Array(Schema.String),
  options: Schema.Array(FlagReference),
  globalOptions: Schema.Array(FlagReference),
  subcommands: Schema.Array(Schema.suspend(() => CommandReference)),
});

const CommandReferenceDocument = Schema.fromJsonString(
  Schema.Struct({ command: CommandReference }),
);

/** Markdown people read as current guidance about the CLI. */
const DOCUMENTATION_ROOTS = [
  "README.md",
  "CONTRIBUTING.md",
  "setup.md",
  "contributing",
  "devops",
  "docs",
  "quality",
  "skills",
  "knowledge",
  "packs",
  "apps/cli/help",
  "apps/cli/site-content",
] as const;

/** Changelogs preserve the commands that existed when each entry was written. */
const isHistoricalRecord = (file: string): boolean => /(?:^|\/)CHANGELOG\.md$/u.test(file);

/**
 * Deliberate negative examples: text that names a command or flag in order to
 * say it does not exist. Each entry is the documentation file and the exact
 * invocation text. Anything else that fails must be corrected at its source.
 */
const NEGATIVE_EXAMPLES: ReadonlyArray<{ readonly file: string; readonly invocation: string }> = [];

/** Flags the argument parser supplies itself, so no command declares them. */
const PARSER_FLAGS = ["--help", "-h", "--version"] as const;

interface CommandSurface {
  /** Subcommand names keyed by the space-joined command path; `""` is `axm`. */
  readonly subcommands: ReadonlyMap<string, ReadonlySet<string>>;
  /** Flags each command declares itself, keyed like `subcommands`. */
  readonly flags: ReadonlyMap<string, ReadonlySet<string>>;
  /** Flags accepted by every command. */
  readonly globalFlags: ReadonlySet<string>;
  /** Every flag declared anywhere, for invocations whose command is a placeholder. */
  readonly everyFlag: ReadonlySet<string>;
  readonly helpTopics: ReadonlySet<string>;
}

/** Every spelling of each flag; a boolean flag is also accepted negated, as `--no-<name>`. */
const flagSpellings = (
  parameters: ReadonlyArray<typeof FlagReference.Type>,
): ReadonlyArray<string> =>
  parameters.flatMap((parameter) => [
    `--${parameter.name}`,
    ...parameter.aliases,
    ...(parameter.type === "boolean" ? [`--no-${parameter.name}`] : []),
  ]);

const buildCommandSurface = (
  root: CommandReference,
  helpTopics: ReadonlyArray<string>,
): CommandSurface => {
  const subcommands = new Map<string, ReadonlySet<string>>();
  const flags = new Map<string, ReadonlySet<string>>();
  const globalFlags = new Set<string>(PARSER_FLAGS);

  const visit = (command: CommandReference, path: ReadonlyArray<string>): void => {
    const key = path.join(" ");
    subcommands.set(
      key,
      new Set(command.subcommands.flatMap((child) => [child.name, ...child.aliases])),
    );
    flags.set(key, new Set(flagSpellings(command.options)));
    for (const flag of flagSpellings(command.globalOptions)) {
      globalFlags.add(flag);
    }
    for (const child of command.subcommands) {
      for (const name of [child.name, ...child.aliases]) {
        visit(child, [...path, name]);
      }
    }
  };
  visit(root, []);

  return {
    subcommands,
    flags,
    globalFlags,
    everyFlag: new Set([...globalFlags, ...Array.from(flags.values()).flatMap((set) => [...set])]),
    helpTopics: new Set(helpTopics),
  };
};

interface Invocation {
  readonly file: string;
  readonly line: number;
  /** The invocation as written, starting at `axm`. */
  readonly text: string;
}

/** `axm` used as a program name, not as part of a path, package, or longer word. */
const INVOCATION_START = /(?<![\w/.@-])axm(?= )/gu;

/** A fence opener: three or more backticks or tildes. */
const FENCE_OPEN = /^\s*(`{3,}|~{3,})/u;

/** A code span: a backtick run closed by the next run of the same length. */
const INLINE_CODE = /(?<!`)(`+)(?!`)([\s\S]*?)(?<!`)\1(?!`)/gu;

/** A line break inside a wrapped code span, with any blockquote marker that follows it. */
const WRAP = /\s*\n\s*(?:>\s*)*/gu;

/** Commands that take a program name as their argument, as in `command -v axm`. */
const NAMES_A_PROGRAM = /(?:\bGet-Command|\bwhich|\bwhere|\btype|\bhash|\bcommand -v)\s+$/u;

/** Where a shell stops reading arguments for the current command. */
const ENDS_COMMAND = /^(?:\|\|?|&&?|;|\d?>>?(?:&\d)?|<|#.*|--)$/u;

const TOKEN = /"[^"]*"|'[^']*'|\S+/gu;

/** The text of one invocation starting at `start`, up to the first shell operator or `--`. */
const invocationTextAt = (code: string, start: number): string => {
  const rest = code.slice(start);
  for (const token of rest.matchAll(TOKEN)) {
    if (ENDS_COMMAND.test(token[0])) {
      return rest.slice(0, token.index).trim();
    }
    if (token[0].endsWith(";")) {
      return rest.slice(0, token.index + token[0].length - 1).trim();
    }
  }
  return rest.trim();
};

const invocationsInCode = (file: string, line: number, code: string): ReadonlyArray<Invocation> => {
  const normalized = code.replaceAll("\\|", "|");
  const invocations: Array<Invocation> = [];
  let argumentsEnd = 0;
  for (const { index: start } of normalized.matchAll(INVOCATION_START)) {
    // `axm` inside another invocation's arguments, as in `axm skills update axm`,
    // or after a program lookup, is a value rather than a command.
    if (start < argumentsEnd || NAMES_A_PROGRAM.test(normalized.slice(0, start))) {
      continue;
    }
    const text = invocationTextAt(normalized, start);
    argumentsEnd = start + text.length;
    invocations.push({ file, line, text });
  }
  return invocations;
};

/**
 * Collects `axm …` invocations from code: inline code spans and fenced blocks.
 * Prose is skipped, because there `axm` followed by a word is ordinary English.
 * A code span may wrap across the lines of its paragraph, and a fenced line
 * ending in `\\` continues onto the next line.
 */
const invocationsIn = (file: string, content: string): ReadonlyArray<Invocation> => {
  const invocations: Array<Invocation> = [];
  let fence: { readonly marker: string; readonly length: number } | undefined;
  let continued: { readonly line: number; readonly code: string } | undefined;
  let paragraph: { readonly line: number; readonly lines: Array<string> } | undefined;

  const flushParagraph = (): void => {
    if (paragraph === undefined) {
      return;
    }
    const text = paragraph.lines.join("\n");
    for (const span of text.matchAll(INLINE_CODE)) {
      const line = paragraph.line + (text.slice(0, span.index).split("\n").length - 1);
      invocations.push(...invocationsInCode(file, line, (span[2] ?? "").replace(WRAP, " ")));
    }
    paragraph = undefined;
  };

  content.split("\n").forEach((text, index) => {
    const line = index + 1;
    if (fence === undefined) {
      const [, opener] = FENCE_OPEN.exec(text) ?? [];
      if (opener !== undefined) {
        flushParagraph();
        fence = { marker: opener.charAt(0), length: opener.length };
      } else if (text.trim() === "") {
        flushParagraph();
      } else {
        paragraph ??= { line, lines: [] };
        paragraph.lines.push(text);
      }
      return;
    }
    // Only a run of the opening marker, at least as long, closes the block.
    const closer = text.trim();
    if (
      closer.length >= fence.length &&
      Array.from(closer).every((character) => character === fence?.marker)
    ) {
      fence = undefined;
      continued = undefined;
      return;
    }
    const code = continued === undefined ? text : `${continued.code} ${text.trim()}`;
    const firstLine = continued?.line ?? line;
    if (code.endsWith("\\")) {
      continued = { line: firstLine, code: code.slice(0, -1).trimEnd() };
      return;
    }
    continued = undefined;
    invocations.push(...invocationsInCode(file, firstLine, code));
  });
  flushParagraph();

  return invocations;
};

/** A bare word that could name a command or help topic. */
const LITERAL = /^[a-z][a-z0-9-]*$/u;

/** Usage notation around flags: `[--flag]`, `(--flag)`, `--flag|--no-flag`. */
const USAGE_NOTATION = /[[\]()|]/u;

/** A flag, optionally with an inline value or trailing punctuation. */
const FLAG = /^(--?[A-Za-z][\w-]*)(?:=.*)?[,.;:…]*$/u;

/** Every flag a token names; quoted values and `<placeholders>` name none. */
const flagsIn = (token: string): ReadonlyArray<string> =>
  /^["'<]/u.test(token)
    ? []
    : token.split(USAGE_NOTATION).flatMap((part) => {
        const [, flag] = FLAG.exec(part) ?? [];
        return flag === undefined ? [] : [flag];
      });

const GLOBAL_FLAGS_TAKING_A_VALUE: ReadonlySet<string> = new Set(["-C", "--directory"]);

/** Combined short flags such as `-jh`. */
const SHORT_FLAG_CLUSTER = /^-[A-Za-z]{2,}$/u;

const isAccepted = (flag: string, accepted: ReadonlySet<string>): boolean =>
  accepted.has(flag) ||
  (SHORT_FLAG_CLUSTER.test(flag) &&
    Array.from(flag.slice(1)).every((letter) => accepted.has(`-${letter}`)));

const problemsIn = (invocation: Invocation, surface: CommandSurface): ReadonlyArray<string> => {
  const [, ...tokens] = invocation.text.match(TOKEN) ?? [];

  // Global flags may precede the command path.
  let position = 0;
  while (position < tokens.length && (tokens[position] ?? "").startsWith("-")) {
    position += GLOBAL_FLAGS_TAKING_A_VALUE.has(tokens[position] ?? "") ? 2 : 1;
  }

  // Longest registered command path.
  const path: Array<string> = [];
  const acceptedFlags = new Set(surface.globalFlags);
  const hasSubcommands = (): boolean => (surface.subcommands.get(path.join(" "))?.size ?? 0) > 0;
  for (;;) {
    const token = tokens[position];
    if (token === undefined || surface.subcommands.get(path.join(" "))?.has(token) !== true) {
      break;
    }
    path.push(token);
    position += 1;
    for (const flag of surface.flags.get(path.join(" ")) ?? []) {
      acceptedFlags.add(flag);
    }
  }

  const command = ["axm", ...path].join(" ");
  const next = tokens[position];
  const problems: Array<string> = [];
  let commandIsKnown = true;

  if (command === "axm help") {
    const subject = tokens.slice(position).filter((token) => !token.startsWith("-"));
    const [first] = subject;
    if (first !== undefined && LITERAL.test(first) && !surface.helpTopics.has(first)) {
      const names = subject.filter((token) => LITERAL.test(token));
      const unknownAt = names.findIndex(
        (name, index) =>
          surface.subcommands.get(names.slice(0, index).join(" "))?.has(name) !== true,
      );
      if (unknownAt !== -1) {
        problems.push(`unknown help topic or command "${names.slice(0, unknownAt + 1).join(" ")}"`);
      }
    }
  } else if (hasSubcommands() && next !== undefined && !next.startsWith("-")) {
    // A command group takes only a subcommand here: a bare word is a command
    // that does not exist, and anything else is a placeholder for one.
    if (LITERAL.test(next)) {
      problems.push(`unknown command "${command} ${next}"`);
    }
    commandIsKnown = false;
  }

  const flags = commandIsKnown ? acceptedFlags : surface.everyFlag;
  for (const flag of tokens.flatMap(flagsIn)) {
    if (!isAccepted(flag, flags)) {
      problems.push(
        commandIsKnown
          ? `unknown flag "${flag}" for "${command}"`
          : `unknown flag "${flag}" for any command`,
      );
    }
  }

  return problems;
};

const isNegativeExample = (invocation: Invocation): boolean =>
  NEGATIVE_EXAMPLES.some(
    (example) => example.file === invocation.file && example.invocation === invocation.text,
  );

/**
 * Markdown git tracks or would track, so a document counts from the moment it
 * is written. A path listed here may already be deleted in the working tree.
 */
const documentationPaths = Effect.sync(() =>
  execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...DOCUMENTATION_ROOTS],
    { cwd: repoRoot, encoding: "utf8" },
  )
    .split("\0")
    .filter((file) => file.endsWith(".md") && !isHistoricalRecord(file)),
);

const documentedInvocations = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const files = yield* documentationPaths;
  const invocations = yield* Effect.forEach(
    files,
    (file) =>
      fs.readFileString(resolve(repoRoot, file)).pipe(
        Effect.map((content) => invocationsIn(file, content)),
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed([])),
      ),
    { concurrency: 16 },
  );
  return invocations.flat();
});

/** Help topic names, derived from their sources the way the help-topic generator names them. */
const helpTopicNames = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const named = (directory: string, extension: string, suffix: string) =>
    fs
      .readDirectory(resolve(cliRoot, directory))
      .pipe(
        Effect.map((files) =>
          files
            .filter((file) => file.endsWith(extension))
            .map((file) => `${file.slice(0, -extension.length)}${suffix}`),
        ),
      );
  return [
    ...(yield* named("help/topics", ".md", "")),
    ...(yield* named("site-content/__generated__/schemas", ".schema.json", "-schema")),
  ];
});

const commandSurface = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const reference = yield* fs
    .readFileString(resolve(cliRoot, "site-content/__generated__/cli-reference/cli-reference.json"))
    .pipe(Effect.flatMap(Schema.decodeUnknownEffect(CommandReferenceDocument)));
  return buildCommandSurface(reference.command, yield* helpTopicNames);
});

const test = <A, E>(effect: Effect.Effect<A, E, FileSystem.FileSystem>) =>
  effect.pipe(Effect.provide(NodeServices.layer));

describe("documented command references", () => {
  it.effect("name only commands and flags the CLI registers, in tracked Markdown", () =>
    test(
      Effect.gen(function* () {
        const surface = yield* commandSurface;
        const invocations = yield* documentedInvocations;

        expect(invocations.length).toBeGreaterThan(500);
        expect(
          invocations
            .filter((invocation) => !isNegativeExample(invocation))
            .flatMap((invocation) =>
              problemsIn(invocation, surface).map(
                (problem) =>
                  `${invocation.file}:${String(invocation.line)}: ${problem} in \`${invocation.text}\``,
              ),
            ),
        ).toEqual([]);
      }),
    ),
  );

  it.effect("recognizes the drift it exists to catch", () =>
    test(
      Effect.gen(function* () {
        const surface = yield* commandSurface;
        const check = (text: string) => problemsIn({ file: "example.md", line: 1, text }, surface);

        expect(check("axm list --details")).toEqual(['unknown flag "--details" for "axm list"']);
        expect(check("axm skills frobnicate")).toEqual(['unknown command "axm skills frobnicate"']);
        expect(check("axm help no-such-topic")).toEqual([
          'unknown help topic or command "no-such-topic"',
        ]);
        expect(check("axm <type> install --no-such-flag")).toEqual([
          'unknown flag "--no-such-flag" for any command',
        ]);
        expect(check("axm list [--json|--no-such-flag] (--details)")).toEqual([
          'unknown flag "--no-such-flag" for "axm list"',
          'unknown flag "--details" for "axm list"',
        ]);
        expect(check("axm -C ./project skills install <name> [flags] -jh")).toEqual([]);
        expect(check("axm help settings-schema")).toEqual([]);
        expect(check("axm instructions enable [--gitignore|--no-gitignore]")).toEqual([]);
      }),
    ),
  );

  it("reads code spans wrapped across lines and blocks nested in longer fences", () => {
    const found = (content: string) =>
      invocationsIn("example.md", content).map(({ line, text }) => `${String(line)}: ${text}`);

    expect(found("Intro.\n\nUse `axm list\n--details` now, or `axm sync`.")).toEqual([
      "3: axm list --details",
      "4: axm sync",
    ]);
    expect(found("An unpaired ` here.\n\nThen `axm list` works.")).toEqual(["3: axm list"]);
    expect(found("````md\n```sh\naxm list \\\n  --json\n```\n````\n`axm sync`")).toEqual([
      "3: axm list --json",
      "7: axm sync",
    ]);
  });

  it("reads one invocation per command, leaving other programs' arguments alone", () => {
    const texts = (code: string) =>
      invocationsInCode("example.md", 1, code).map((invocation) => invocation.text);

    expect(texts("axm list --json | jq --raw-output . && axm skills update axm --preview")).toEqual(
      ["axm list --json", "axm skills update axm --preview"],
    );
    expect(texts("Get-Command axm -All")).toEqual([]);
    expect(texts("cat axm.json; pnpm axm --version")).toEqual(["axm --version"]);
  });
});
