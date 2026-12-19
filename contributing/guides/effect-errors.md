---
status: active
last-reviewed: 2026-12-19
version: 0.7.0
description: Consult when an AXM service or command can fail. Defines the AXM-only expected-error boundary, AppError, registry translation, and cancellation policy.
depends-on:
  - ./effect.md
---

# Effect Errors in AXM

Portable error modeling belongs to the Effect v4 Knowledge guide for
[error modeling](../../agent_extensions/registry.agentxm.ai/@craigsmitham/knowledge/effect/src/error-modeling.md).
This guide defines AXM's application boundary.

## Boundary model

Services may expose focused typed errors when callers need distinct recovery.
A command handler's error channel is
[`ExpectedCliError`](../../apps/cli/src/cli-runtime/runtime-envelope.ts), the
union `withRuntime` accepts: `AppError`, `WorkspaceFailure`,
`OutputWriteFailed`, and the cancellation types `QuestionCancelled`,
`WorkspaceInitializationCancelled`, and `InstallSelectionCancelled`. A
`WorkspaceFailure` passes through unchanged; the runtime envelope projects it
to `AppError` once. Translate any other expected failure to `AppError` in the
handler.

Do not use `Effect.orDie`, `Effect.die`, thrown exceptions, or unchecked
Promise rejection to erase configuration, filesystem, network, registry,
authentication, validation, or persistence failures. Defects are reserved for
violated internal invariants that callers cannot recover from.

```text
service errors -> command translation -> ExpectedCliError -> runtime
```

Every typed workspace failure is rendered once, into a `StepFailure`, by its
owner. Each owner defines its failure family with `defineFailureFamily`, which
pairs the family's classes with the renderer that covers exactly them.
`@agentxm/workspace-kernel` renders the closed `KernelFailure` union, the
failures of its families, through `kernelFailureToStepFailure`. An extension
kind's error carries its own wording through the kernel's
`ExtensionKindFailure` brand, which the materialization family recognizes and
renders structurally. A policy refusal is the kernel's `OperationRefused`,
built with its family's helper, which stamps the family's diagnostic kind:
`installRefused` or `syncRefused` in the kernel, and `authoringRefused`,
`configurationRefused`, or `publishRefused` in the features. The authoring
feature exports its family for the failures specific to it.
[`app-error/failure-catalog`](../../apps/cli/src/app-error/failure-catalog.ts)
composes them into `WorkspaceFailure`, `workspaceFailureToStepFailure`, and
`WorkspaceFailureConversionLive`, which `runtime.ts` provides once as the
kernel's `StepFailureConversion` port. Plan steps settle with that value, and
`app-error/conversions` projects it into `AppError`, so a failure reads the
same on the direct and plan paths. Put a family's wording beside its owner
(kernel slice, kind, or feature); the catalog composes and never renders, and
the CLI adds no rendering of its own for a workspace failure.

`AppError` is AXM's single CLI-facing failure. Use `makeAppError`, preserve the
original `cause`, and choose one category from the closed
[`OPERATION_ERROR_CATEGORIES`](../../packages/core/workspace-kernel/src/operations/errors.ts)
list. Numeric exit status is a pure mapping owned by
[`ExitCode`](../../apps/cli/src/app-error/app-error.ts); the
[exit codes help topic](../../apps/cli/help/topics/exit-codes.md) states each
category's meaning.

- `usage` means the invocation shape is wrong; `validation` means a parsed
  value violates domain rules.
- `issues` means a diagnostic command completed and found actionable problems;
  `internal` means the command failed unexpectedly.
- `auth` means presented credentials were rejected, are invalid, or expired;
  `forbidden` means the authenticated identity lacks permission.
  [Authentication](authentication.md) owns the choice among `auth`,
  `auth_required`, `auth_expired`, and `auth_denied`.
- Operational errors may use `suggestions`, or the `recover` and optional `cmd`
  convenience fields, for a direct prerequisite such as authentication. Lint
  findings follow the fact-only contract in
  [Lint](../../docs/architecture/commands/lint.md)
  and never carry recovery suggestions.

## Registry failures

Translate generated Registry client failures with
`registryClientErrorToProblem` or `registryErrorToProblem` from
`packages/supporting/registry-client/src/translate.ts`; `@agentxm/workspace-kernel`
renders the typed registry failures with their metadata, and the application
boundary projects them to `AppError` through `app-error/conversions`. Do not
add operation-local HTTP status
switches. Keep RFC 9457 response bodies opaque in `metadata.response`; decode a
focused schema next to a use case that needs a specific field. Configure transport, transient retry, and client provision at
the shared boundary described by the Effect v4
[HTTP client](../../agent_extensions/registry.agentxm.ai/@craigsmitham/knowledge/effect/src/http-client.md)
guide.

The generated Registry contract uses native RFC 9457 problem type URIs. Product
reason codes remain structured extensions where they select recovery, but a
reason does not necessarily equal the final segment of the type URI. Decode
specialized lint and identity failures with generated schemas. Do not accept
legacy `kind` or redundant `error` discriminators as alternate contracts.

Use the HTTP status for categorization and the validated `x-request-id` header
for correlation, including when a body cannot be decoded. A body member cannot
override that header. Native request-validation problems may be `about:blank`
without product codes or issue pointers; safe server failures need not disclose
schema or provider details. Preserve raw response evidence only as diagnostics,
not as an alternate source for typed recovery decisions.

## Cancellation and interruption

Cancellation is control flow, not an `AppError`. A cancelled prompt fails with
`QuestionCancelled`. The owning interaction maps it to its own meaning where
one exists: workspace initialization fails with
`WorkspaceInitializationCancelled`, install selection with
`InstallSelectionCancelled`, and the shared plan confirmation returns the
`cancelled` `ApplyConfirmation`, which settles the plan as declined with no
writes. Each reaches the runtime as a `cancelled` outcome and exit 0.

SIGINT is different: graceful shutdown interrupts the active fiber, awaits
rollback finalizers, emits `interrupted`, and exits 130.

`withRuntime` accepts only `Effect<A, ExpectedCliError, R>`. Translate other
expected errors before that boundary; defects remain defects.

## Failure-collapse census

The 2026-08 census reviewed 148 production uses of the catch-all combinator
(`Effect.catch` in Effect v4), `catchCause`, `option`, and `ignore`. A collapse is sanctioned only when the reduced result
is itself the feature contract: an existence/optional probe, best-effort
discovery or diagnostic collection, idempotent cleanup, or translation at the
owning application boundary. Preserve the cause in logs or the translated
`AppError` when the caller still needs failure evidence.

The census removed unsafe operational collapses in package materialization,
configuration writes, inspection, Git execution, and archive validation.
Repository gates now reject thrown `Effect.sync` bodies and undocumented
`Effect.orDie`/`Layer.orDie` sites. Do not turn a new filesystem, network,
authentication, configuration, validation, or persistence failure into
`Option.none`, `false`, an empty collection, or success without documenting why
that value is the complete domain result.

## Checklist

- [ ] Command error channel is within `ExpectedCliError`.
- [ ] `makeAppError` preserves the original cause.
- [ ] Registry failures use the shared translator.
- [ ] Prompt cancellation and process interruption retain distinct semantics.
