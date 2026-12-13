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
