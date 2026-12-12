import { Param, Flag } from "effect/cli";

export const backfillFlag = Flag.Boolean("backfill").pipe(
  Param.withDescription("Publish an unpublished version lower than the highest published version"),
  Param.withDefault(false),
);
