import { withParameterRange } from "../../cli-parameters.js";
import { Param, Flag } from "effect/cli";

export const waitForHumanOption = Flag.Int("wait-for-human").pipe(
  Param.withDescription(
    "Wait up to this many seconds for a person to approve in a browser; implies --device-code",
  ),
  withParameterRange(1, Number.MAX_SAFE_INTEGER),
  Flag.optional,
);
