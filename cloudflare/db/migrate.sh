#!/usr/bin/env bash
# Runs the scripts in database/ that this database has not seen yet, in order, each in one transaction.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
: "${ADMIN_DATABASE_URL:?Set ADMIN_DATABASE_URL}"
source "$here/names.env"

run() { psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

run <<SQL
SET ROLE $APP_DB_ROLE;
CREATE TABLE IF NOT EXISTS $APP_DB_SCHEMA.schema_history (
    script VARCHAR(255) PRIMARY KEY,
    run_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
SQL

for file in "$here"/../../database/*.sql; do
  script="$(basename "$file")"
  [ -n "$(run -At -c "SELECT 1 FROM $APP_DB_SCHEMA.schema_history WHERE script = '$script'")" ] && continue

  {
    echo "SET ROLE $APP_DB_ROLE;"
    echo "SET search_path = $APP_DB_SCHEMA;"
    # The grants name a login that exists only on a developer's computer. Here the app owns the tables.
    sed '/^GRANT /,/;/d' "$file"
    echo ";INSERT INTO schema_history (script) VALUES ('$script');"
  } | run --single-transaction -f -
  echo "Ran $script"
done
