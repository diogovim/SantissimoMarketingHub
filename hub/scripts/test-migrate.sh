#!/usr/bin/env bash
# Checks the migration, admin and seed scripts' SQL on an empty database.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/pg-local.sh
trap stop_pg EXIT
psql "$DATABASE_URL" -qc "create database empty_db"
export DATABASE_URL="${DATABASE_URL%/postgres}/empty_db"
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -f tests/db/supabase_shim.sql
node scripts/migrate.mjs && node scripts/migrate.mjs && node scripts/seed-dev.mjs
