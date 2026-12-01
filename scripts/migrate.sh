#!/bin/sh
# Non-interactive `migrate dev`: writes a migration from the schema diff, then applies it. Usage: scripts/migrate.sh <name>
set -e
dir="prisma/migrations/$(date -u +%Y%m%d%H%M%S)_$1"
sql=$(npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script)
case "$sql" in *"empty migration"*|"") echo "no changes"; exit 0;; esac
mkdir -p "$dir" && printf '%s\n' "$sql" > "$dir/migration.sql"
npx prisma migrate deploy && npx prisma generate
