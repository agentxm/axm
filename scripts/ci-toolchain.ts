import * as Schema from "effect/Schema";
import { getStaticTOMLValue, parseTOML } from "toml-eslint-parser";

const version = Schema.String.check(Schema.isPattern(/^\d+\.\d+\.\d+$/u));
const decode = Schema.decodeUnknownSync(
  Schema.Struct({
    tools: Schema.Struct({ node: version, pnpm: version, bun: version }),
  }),
);

/** The exact runtime pins shared by local checks and both release verification matrices. */
export const runtimePinsFromMise = (source: string) =>
  decode(getStaticTOMLValue(parseTOML(source))).tools;

const numbers = (text: string) => text.split(".").map((part) => Number.parseInt(part, 10));
const precedes = (left: readonly number[], right: readonly number[]) => {
  for (const [index, value] of left.entries()) {
    const other = right[index] ?? 0;
    if (value !== other) return value < other;
  }
  return false;
};

/**
 * One Node line across the workspace: every declared `engines.node` is the same
 * `>=` floor, the mise pin runs that line at or above the floor, and the ambient
 * Node types describe the same major. Returns one message per disagreement.
 */
export const nodeLineErrors = (line: {
  readonly pin: string;
  readonly engines: ReadonlyArray<readonly [manifest: string, range: string | undefined]>;
  readonly typesNode: string | undefined;
}): readonly string[] => {
  const errors: string[] = [];
  const declared = line.engines.flatMap(([manifest, range]) =>
    range === undefined ? [] : [[manifest, range] as const],
  );
  const ranges = [...new Set(declared.map(([, range]) => range))];
  if (ranges.length !== 1) {
    errors.push(
      `every engines.node must declare one shared floor; found ${
        declared.map(([manifest, range]) => `${manifest}: ${range}`).join(", ") || "none"
      }`,
    );
    return errors;
  }
  const floor = /^>=(\d+\.\d+\.\d+)$/u.exec(ranges[0] ?? "")?.[1];
  if (floor === undefined) {
    errors.push(`engines.node must be an exact >= floor; found ${ranges[0] ?? ""}`);
    return errors;
  }
  const pin = numbers(line.pin);
  const minimum = numbers(floor);
  if (pin[0] !== minimum[0] || precedes(pin, minimum)) {
    errors.push(
      `mise.toml node ${line.pin} must be on the engines.node major line at or above ${floor}`,
    );
  }
  const typesMajor = /^\D*(\d+)\./u.exec(line.typesNode ?? "")?.[1];
  if (typesMajor === undefined || Number.parseInt(typesMajor, 10) !== minimum[0]) {
    errors.push(
      `the catalog @types/node (${line.typesNode ?? "missing"}) must match the engines.node major ${String(minimum[0])}`,
    );
  }
  return errors;
};
