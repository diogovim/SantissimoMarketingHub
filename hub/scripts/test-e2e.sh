#!/usr/bin/env bash
# Production build + browser flows against a throwaway database and the Auth/Storage test double.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/pg-local.sh
trap stop_pg EXIT
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test
export SUPABASE_SECRET_KEY=sb_secret_test
export NEXT_PUBLIC_SITE_URL=http://localhost:3100
export RATE_LIMIT_SALT=test-salt
unset TURNSTILE_SECRET_KEY NEXT_PUBLIC_TURNSTILE_SITE_KEY CRON_SECRET
[ -n "${SKIP_BUILD:-}" ] || npx next build >/dev/null
node tests/e2e/flow.mjs
