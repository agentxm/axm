# HTTP provider work during configured update

Two installed Skills, `review` and `ship`, select distinct entries from the same v0.2 publisher index. The fixture installs them through public lifecycle entry points, clears the server's request log, prepares a configured update and applies it. A loopback HTTP server records the request path and response-body size. The fixture maps its public HTTPS origin to that server through the selected artifact transport. All payload bytes, package digests and local files are real. [Executable fixture](../../../packages/core/workspace-features/src/lifecycle/update/http-index-work.test.ts)

| Current Skills      | Index GETs | Package GETs | Response-body bytes | Additional GETs on apply |
| ------------------- | ---------: | -----------: | ------------------: | -----------------------: |
| Base `50ee63d`      |          2 |            2 |                 922 |                        0 |
| Shared observations |          1 |            0 |                 421 |                        0 |

The index is 421 bytes. The two Skill documents are 41 and 39 bytes. Each configured entry still selects its own offer and checks its local installation. Reuse requires the selected index entry, publisher digest, artifact URL and format to match that verified installation. Applying an unchanged selection independently checks the local candidate under admission.

Run `pnpm exec nx run workspace-features:test --args="http-index-work"` in a checkout with dependencies installed. To reproduce the base result, copy the linked test unchanged to the same package path in a disposable checkout of `50ee63d` and run the same target. Its first request-budget assertion shows the four GETs; the preceding assertions verify a no-op outcome and unchanged request count during apply.

| Changed condition                                                    | Recorded behavior                                                                                                                                                                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit the canonical Skill after preparing                             | Apply reports a stale candidate and makes zero network requests. A new preparation fetches the edited Skill's 41 published bytes and leaves the current sibling's payload alone. Removing the local file also fetches its 41 bytes.           |
| Move the payload, change its digest or change the advertised format  | The publisher serves the moved 41-byte document even though its digest is unchanged. A new digest at the original path transfers the new document. Advertising the document as an archive transfers it and fails ordinary package validation. |
| Change provider binding during one workspace query                   | The first reader receives the index. An independently bound reader receives HTTP 403 for the same index URL. Returning to the first reader reuses its successful observation.                                                                 |
| Publish a URL with embedded credentials, refuse access or disconnect | The credential-bearing offer is rejected when the index is read. A denied or unreachable index produces failed configured entries. The publisher receives one index request in each failed selection and zero payload requests.               |
| Publish a legacy file inventory                                      | One index request serves both selections. Each selected Skill transfers its listed file because the index supplies no publisher digest for it.                                                                                                |

The existing lifecycle specification separately exercises accepted-artifact restore and reinstall, changed-byte refusal, archives and explicit update across both index formats. [HTTP Skill lifecycle](../../../packages/core/workspace-features/src/lifecycle/install/skills/http-skills-retain-accepted-artifacts.spec.ts)
