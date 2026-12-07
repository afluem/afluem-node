# AGENTS.md

`afluem-node` is the TypeScript and Node.js SDK of Afluem (npm `afluem`).
`docs/sdk-conventions.md` in the Afluem repository is the spec; a rule there
wins over this file and over the code.

## Commands

`mise install` once, then plain `just <recipe>` (`just --list`).

- `just check` before the first edit and after the last; done means it
  exits 0. `just check-ci` adds actionlint, zizmor and `pack-check`.
- `just fmt` when Biome names unformatted files.
- `just openapi` copies `api/openapi.yaml` from `../afluem` (`AFLUEM_REPO`)
  and runs the drift test.
- `just contract` runs `tests/contract` against a live instance
  (`AFLUEM_BASE_URL`, `AFLUEM_API_KEY`; a real send needs
  `AFLUEM_TEST_FROM` and `AFLUEM_TEST_TO`).

## Rules

- Scope: the `/v1` operations whose `security` includes `apiKey`, plus
  `verifyWebhook`. `tests/unit/drift.test.ts` lists them and fails when the
  contract differs, or when a schema or enum the SDK types changes.
- Layout: `src/client.ts` holds the client, the request loop, retries and
  timeouts; one file per resource (`src/emails.ts`) with its wire types;
  `src/errors.ts`; `src/webhooks.ts`. Add a file only for a new resource.
- Names come from the contract: schema names for types, wire names for
  fields (`reply_to`), open enums as `(typeof list)[number] | (string & {})`.
- `src/` uses only what every `fetch` runtime has (`fetch`, `Headers`,
  `AbortSignal`, Web Crypto, `atob`); `tsconfig.build.json` has no Node
  types. Imports end in `.ts`. ESM only; `require` works through
  Node's `require(esm)`, hence `engines` `>=22.12.0`.
- No runtime dependencies.
- Unit tests call the public API with a fake `fetch`
  (`tests/helpers/fetch.ts`) and `mock.timers` for time; no real sleeps,
  no private members, and no network beyond the loopback `node:http`
  server that proves a 307 is not followed. Every README code block is a file in
  `examples/`, compiled by `tsc` and checked by `tests/unit/readme.test.ts`.
- TSDoc on exported symbols states the contract (units, errors, null);
  no other comments except `x-release-please-version` in `src/version.ts`.
- Exact versions published at least 14 days before adoption
  (`pnpm-workspace.yaml` `minimumReleaseAge`); actions pinned by SHA with
  `# vX.Y.Z`.
- Releases: release-please; pull request titles are Conventional Commits
  (`just title-check`).
