#!/usr/bin/env bash
# Creates the random secrets SEO Studio needs on the server, without printing any of them.
# Existing files are kept, so running it again is safe.
# Usage (on the server): bash ~/seo-studio/app/deploy/init-secrets.sh
set -euo pipefail

dir="${1:-$HOME/seo-studio/secrets}"
umask 077
mkdir -p "$dir"
chmod 700 "$dir"

random_hex() { openssl rand -hex "$1"; }
# Letters and digits only, so it's easy to type on the login screen. 24 characters is about 142 bits.
random_password() {
  local chars
  chars=$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9') # no `head` here: an early close would trip pipefail
  printf '%s' "${chars:0:24}"
}

create() {
  local name="$1"; shift
  local file="$dir/$name"
  if [[ -s "$file" ]]; then
    echo "kept     $name"
  else
    "$@" > "$file"
    echo "created  $name"
  fi
  chmod 600 "$file"
}

create postgres_password random_hex 24   # hex: safe inside the database URL
create session_secret random_hex 32
create cron_secret random_hex 24
create app_password random_password

if [[ ! -s "$dir/openai_api_key" ]]; then
  echo "missing  openai_api_key   (from your computer: deploy/push-secret.sh OPENAI_API_KEY)"
fi
if [[ ! -s "$dir/bing_webmaster_api_key" ]]; then
  echo "optional bing_webmaster_api_key (free keyword search counts: deploy/push-secret.sh BING_WEBMASTER_API_KEY)"
fi
