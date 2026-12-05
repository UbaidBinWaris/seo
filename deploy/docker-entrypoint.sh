#!/bin/sh
# Loads secrets from files into environment variables, then runs the container's command.
# The files are mounted at start-up (deploy/compose.yaml), so secrets never end up in the image,
# in `docker inspect`, or in the compose file. One file per value, named in lowercase:
#   app_password, session_secret, cron_secret, openai_api_key, postgres_password, ...
# An empty or missing file means "not configured".
set -eu

secrets_dir="${SECRETS_DIR:-/run/secrets}"

for name in APP_PASSWORD SESSION_SECRET CRON_SECRET OPENAI_API_KEY DATAFORSEO_LOGIN DATAFORSEO_PASSWORD PAGESPEED_API_KEY POSTGRES_PASSWORD; do
  file="$secrets_dir/$(printf '%s' "$name" | tr '[:upper:]' '[:lower:]')"
  [ -e "$file" ] || continue
  if [ ! -r "$file" ]; then
    echo "seo-entrypoint: can't read $file (check its owner and permissions)" >&2
    continue
  fi
  value=$(cat "$file")
  if [ -n "$value" ]; then export "$name=$value"; fi
done

# Build the database address from its parts, so the password lives in one file only.
if [ -z "${DATABASE_URL:-}" ] && [ -n "${POSTGRES_PASSWORD:-}" ]; then
  export DATABASE_URL="postgresql://${POSTGRES_USER:-seo}:${POSTGRES_PASSWORD}@${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432}/${POSTGRES_DB:-seo}?schema=public"
fi
unset POSTGRES_PASSWORD value

exec "$@"
