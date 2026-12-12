import { Param, Flag } from "effect/cli";
import {
  DEFAULT_WORKSPACE_SCOPE,
  WORKSPACE_SCOPES,
} from "@agentxm/extension-model/unstable/workspace-scope";

export const scopeFlag = Flag.Literals("scope", WORKSPACE_SCOPES).pipe(
  Param.withDescription("Workspace scope"),
  Param.withDefault(DEFAULT_WORKSPACE_SCOPE),
);
