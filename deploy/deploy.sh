#!/usr/bin/env bash
# Deploys the code on this computer (including changes not pushed yet) to the server.
# Pushing to main does the same automatically through GitHub Actions (.github/workflows/deploy.yml).
# Usage: deploy/deploy.sh [ssh-host]      (default host: scanova)
#
# Only files git tracks or would track are sent, and .env / secrets are filtered out a second time,
# so secrets on this computer never leave it. Secrets on the server live in ~/seo-studio/secrets.
set -euo pipefail

host="${1:-scanova}"
cd "$(dirname "$0")/.."

send=()
while IFS= read -r -d '' file; do
  [[ -f "$file" ]] || continue # deleted locally but not committed yet
  case "$file" in
    .env | .env.* | */.env | */.env.* | secrets/* | *service-account*.json) continue ;;
  esac
  send+=("$file")
done < <(git ls-files -z --cached --others --exclude-standard)

# Install the server-side script first, so the very first deploy works too.
ssh "$host" 'umask 077 && mkdir -p seo-studio && cat > seo-studio/server-deploy.sh.new && chmod 700 seo-studio/server-deploy.sh.new && mv seo-studio/server-deploy.sh.new seo-studio/server-deploy.sh' < deploy/server-deploy.sh

echo "Sending ${#send[@]} files to $host…"
printf '%s\0' "${send[@]}" | tar --null -T - -czf - | ssh "$host" 'seo-studio/server-deploy.sh'
