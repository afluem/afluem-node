set shell := ["mise", "exec", "--", "bash", "-euo", "pipefail", "-c"]

afluem := env("AFLUEM_REPO", "../afluem")

[private]
default:
    @just --list

[doc("Install the dev dependencies (run `mise install` first)")]
setup:
    pnpm install --frozen-lockfile

[doc("Format TypeScript, JavaScript and JSON in place and apply safe lint fixes")]
fmt:
    pnpm exec biome check --write .

[doc("Lint, typecheck, unit tests with coverage, the build, and the import, require and type smoke tests")]
check: lint typecheck test build smoke

[doc("check, plus the workflows and the published file list, as CI runs them")]
check-ci: check workflow-check pack-check

[private]
lint:
    pnpm exec biome check .

[private]
typecheck:
    pnpm exec tsc -p tsconfig.json

[doc("Unit tests with a fake fetch, with the drift check against openapi/openapi.yaml; fails under the coverage floor")]
test:
    node --test --test-timeout=5000 --experimental-test-coverage --test-coverage-include='src/**' --test-coverage-lines=98 --test-coverage-branches=90 --test-coverage-functions=100 'tests/unit/**/*.test.ts'

[doc("Only the drift check: fail when openapi/openapi.yaml gives an API key an operation, field or enum value the SDK lacks")]
drift:
    node --test --test-timeout=5000 'tests/unit/drift.test.ts'

[doc("Contract tests against a running instance; skipped unless AFLUEM_BASE_URL and AFLUEM_API_KEY are set (AFLUEM_TEST_FROM and AFLUEM_TEST_TO send a real message)")]
contract:
    node --test 'tests/contract/**/*.test.ts'

[doc("Build the ESM files and type declarations into dist/")]
build:
    node scripts/build.mjs

[doc("Import and require the build and typecheck an ESM and a CJS consumer of it, on the active Node")]
smoke:
    node tests/smoke/smoke.mjs
    node tests/smoke/smoke.cjs
    pnpm exec tsc -p tests/smoke/tsconfig.json

[doc("Copy api/openapi.yaml from the Afluem repository (AFLUEM_REPO, default ../afluem) into openapi/, then run the drift check")]
openapi:
    cp "{{afluem}}/api/openapi.yaml" openapi/openapi.yaml
    just drift

[doc("Fail if the package would publish a file outside dist/ or miss an entry point")]
pack-check:
    #!/usr/bin/env -S mise exec -- bash
    set -euo pipefail
    files="$(npm pack --dry-run --json --ignore-scripts | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].files.map(f=>f.path).join("\n")))')"
    unexpected="$(grep -Ev '^(dist/[a-z]+\.(js|d\.ts)|package\.json|README\.md|LICENSE|CHANGELOG\.md)$' <<< "$files" || true)"
    if [ -n "$unexpected" ]; then echo "pack-check: unexpected files:"; echo "$unexpected"; exit 1; fi
    for f in dist/index.js dist/index.d.ts; do
      grep -qx "$f" <<< "$files" || { echo "pack-check: $f is missing; run just build"; exit 1; }
    done
    echo "pack-check: $(wc -l <<< "$files" | tr -d ' ') files"

[doc("Lint the GitHub Actions workflows with actionlint and zizmor")]
workflow-check:
    actionlint
    zizmor --offline --no-progress .github/workflows

commit_pattern := '^(feat|fix|perf|revert|docs|build|ci|chore|refactor|test)(\([a-z0-9-]+\))?!?: [^A-Z].*$'

[doc("Check that a pull request title is a Conventional Commit; squash merge makes it the commit on main")]
title-check title:
    #!/usr/bin/env bash
    set -euo pipefail
    title={{quote(title)}}
    pattern='{{commit_pattern}}'
    if [[ ! "$title" =~ $pattern ]]; then
      echo "\"$title\" is not <type>(<scope>): <summary> with a lowercase summary" >&2; exit 1
    elif (( ${#title} > 80 )); then
      echo "\"$title\" is longer than 80 characters" >&2; exit 1
    fi
