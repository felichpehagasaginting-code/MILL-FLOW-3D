#!/bin/sh
set -eu

# Run only versioned *.up.sql migrations in lexical order during fresh container init
for migration in /migrations/*.up.sql; do
  if [ -f "$migration" ]; then
    echo "Applying migration: $migration"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$migration"
  fi
done
