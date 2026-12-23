#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/pg-local.sh
trap stop_pg EXIT
npx vitest run --config vitest.db.config.ts
