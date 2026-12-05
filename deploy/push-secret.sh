#!/usr/bin/env bash
# Copies one value from your local .env into the server's secrets folder without printing it.
# The value goes through the encrypted SSH connection only; it never appears in a command line.
# Usage: deploy/push-secret.sh OPENAI_API_KEY [ssh-host]
set -euo pipefail

name="${1:?Usage: deploy/push-secret.sh VARIABLE_NAME [ssh-host]}"
host="${2:-scanova}"
[[ "$name" =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "Variable names use capital letters, digits and _." >&2; exit 1; }

cd "$(dirname "$0")/.."
line=$(grep -E "^${name}=" .env | tail -n 1) || { echo "$name isn't in .env" >&2; exit 1; }
value=${line#*=}
value=${value%$'\r'}
if [[ $value == \"*\" || $value == \'*\' ]]; then value=${value:1:-1}; fi
[[ -n "$value" ]] || { echo "$name is empty in .env" >&2; exit 1; }

file=$(tr '[:upper:]' '[:lower:]' <<<"$name")
# printf is a shell builtin, so the value is never visible in the process list.
printf '%s' "$value" | ssh "$host" "umask 077 && mkdir -p seo-studio/secrets && cat > seo-studio/secrets/$file && chmod 600 seo-studio/secrets/$file"
echo "Saved $name on $host (${#value} characters)."
echo "Restart the app to use it: ssh $host 'cd seo-studio/app && docker compose -f deploy/compose.yaml restart app'"
