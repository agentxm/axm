import {
  RegistryClientFactory,
  RegistryOperationFailed,
  type ValidateExtensionAccessArgs,
} from "@agentxm/registry-client";
import { NetworkDisabled } from "@agentxm/host-primitives";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { AcquiredContent, sourceRefContentKey } from "../../../acquisition/index.js";
import {
  CurrentOperationUnit,
  makeWorkspaceObservation,
  observationInputIdentity,
} from "../../../operations/index.js";
import { makePreparationResource } from "../../../workspace-state/index.js";
import type { SourceHostProvidersService } from "../../service.js";
import { coalesceSuccessful, sharedAcquisitions } from "../../shared-acquisitions.js";
import { RegistryContentAccess } from "./content-access.js";

const preparation = makePreparationResource(sharedAcquisitions<string>);
const authorizations = makeWorkspaceObservation<
  ReturnType<typeof coalesceSuccessful<string>>,
  never,
  void
>("documents");

/** Read-only planning consumers can share one private extraction of a pinned archive.
 * Each independent exposure checks current Registry eligibility. Mutating consumers
 * and scoped content callbacks obtain their own materials through the provider. */
export const makePlanningPackageReader =
  (factory: typeof RegistryClientFactory.Service, source: SourceHostProvidersService["fetch"]) =>
  (ref: Extract<ExtensionRef, { refType: "registry" }>) =>
    Effect.gen(function* () {
      const fetch = Effect.suspend(() => source(ref)).pipe(Effect.map((files) => files.directory));
      if (
        Option.isNone(ref.integrity) ||
        (ref.lifecycleWarnings?.length ?? 0) > 0 ||
        (yield* NetworkDisabled)
      )
        return yield* fetch;
      const resources = yield* preparation;
      if (
        !resources ||
        Option.isSome(yield* Effect.serviceOption(AcquiredContent)) ||
        Option.isSome(yield* Effect.serviceOption(RegistryContentAccess))
      )
        return yield* fetch;
      const reportsProgress = Option.isSome(yield* Effect.serviceOption(CurrentOperationUnit));
      const endpoint = ref.source.location;
      const authority = yield* factory.authorityContext(endpoint);
      const key = JSON.stringify([
        observationInputIdentity(source),
        observationInputIdentity(factory),
        authority.id,
        authority.generation,
        sourceRefContentKey(ref),
      ]);
      const exact: ValidateExtensionAccessArgs = {
        owner: ref.owner,
        type: ref.type,
        name: ref.name,
        exact: {
          version: ref.version,
          integrity: ref.integrity.value,
          publisherBindingId: ref.publisherBindingId,
        },
      };
      const lookup = Effect.gen(function* () {
        let acquired = false;
        const directory = yield* resources(
          key,
          fetch.pipe(
            Effect.withSpan("Registry.acquirePlanningPackage"),
            Effect.tap(() =>
              Effect.sync(() => {
                acquired = true;
              }),
            ),
          ),
        );
        if (!acquired) {
          // A progress-bearing collector gets the provider's real download events.
          // Its first download can serve a later read-only, independently admitted review.
          if (reportsProgress) return yield* fetch;
          const client = yield* factory.forEndpoint(endpoint);
          const results = yield* client
            .validateExtensionAccessBatch([exact])
            .pipe(Effect.withSpan("Registry.confirmPlanningPackage"));
          if (results.length !== 1 || !results[0])
            return yield* new RegistryOperationFailed({
              category: "internal",
              detail: "Registry did not return the requested package admission.",
            });
          if (Result.isFailure(results[0])) return yield* Effect.fail(results[0].failure);
        }
        return directory;
      });
      const selected = yield* authorizations(
        undefined,
        Effect.sync(() => coalesceSuccessful<string>()),
      );
      const result = yield* reportsProgress ? lookup : selected(key, lookup, lookup);
      const current = yield* factory.authorityContext(endpoint);
      if (current.id !== authority.id || current.generation !== authority.generation)
        return yield* new RegistryOperationFailed({
          category: "conflict",
          detail: "Registry authorization changed during package inspection.",
        });
      return result;
    });
