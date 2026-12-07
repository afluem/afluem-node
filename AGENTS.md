# AGENTS.md

`afluem-node` is the TypeScript and Node.js SDK of Afluem (npm `afluem`). `docs/sdk-conventions.md` in the Afluem repository is the spec; it wins over this file and the code.

## Commands

`mise install` once, then plain `just <recipe>` (`just --list`).

- `just check` before the first edit and after the last; done means it exits 0. `just check-ci` adds actionlint, zizmor and `pack-check`.
- `just fmt` when Biome names unformatted files.
- `just openapi` copies `api/openapi.yaml` from `../afluem` (`AFLUEM_REPO`) and runs the drift test.
- `just contract` runs `tests/contract` against an instance (`AFLUEM_BASE_URL`, `AFLUEM_API_KEY`; a real send needs `AFLUEM_TEST_FROM` and `AFLUEM_TEST_TO`).

## Rules

- Scope: the `/v1` operations whose `security` includes `apiKey`, plus `verifyWebhook`. `tests/unit/drift.test.ts` fails when the contract, or a schema or enum the SDK types, differs.
- Layout: `src/client.ts` (client, request loop, retries, timeouts), one file per resource with its wire types (`src/emails.ts`), `src/errors.ts`, `src/webhooks.ts`. A new file only for a new resource.
- Names come from the contract: schema names for types, wire names for fields (`reply_to`), open enums as `(typeof list)[number] | (string & {})`.
- `src/` uses only what every `fetch` runtime has (`fetch`, `Headers`, `AbortSignal`, Web Crypto, `atob`); `tsconfig.build.json` has no Node types. Imports end in `.ts`.
- ESM only; `require` works through Node's `require(esm)`, hence `engines` `>=22.12.0`. No runtime dependencies.
- Unit tests call the public API with a fake `fetch` (`tests/helpers/fetch.ts`) and `mock.timers`: no real sleeps, no private members, no network beyond the loopback `node:http` server that proves a 307 is not followed.
- Every README `ts` block is a whole file of `examples/`, which `tsc` compiles; `tests/unit/readme.test.ts` checks that each example is in the README.
- TSDoc on exported symbols states the contract (units, errors, null); no other comments except `x-release-please-version` in `src/version.ts`.
- Exact dependency versions published at least 14 days before adoption (`minimumReleaseAge` in `pnpm-workspace.yaml`); actions pinned by SHA with `# vX.Y.Z`.
- Releases: release-please; pull request titles are Conventional Commits (`just title-check`).
