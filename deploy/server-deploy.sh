#!/usr/bin/env bash
# Runs on the server: reads SEO Studio's code as a .tar.gz on standard input, builds the images and
# restarts the stack. Installed at ~/seo-studio/server-deploy.sh. Used by:
#   - deploy/deploy.sh from your computer
#   - GitHub Actions, whose SSH key may run nothing but this script (deploy/setup-github-deploy.sh)
# It never prints secrets: GitHub Actions logs are public for public repositories.
set -euo pipefail

# Everything runs inside main(), so bash has read the whole file before the last step replaces it.
main() {
  local base="$HOME/seo-studio"
  mkdir -p "$base"
  chmod 700 "$base"
  cd "$base"

  exec 9> .deploy.lock
  flock -w 900 9 || { echo "Another deploy is still running." >&2; exit 1; }

  echo "Unpacking the code…"
  rm -rf app.new
  mkdir app.new
  tar -xzf - -C app.new
  if [[ ! -f app.new/Dockerfile || ! -f app.new/deploy/compose.yaml ]]; then
    rm -rf app.new
    echo "The upload has no Dockerfile or deploy/compose.yaml. Nothing changed." >&2
    exit 1
  fi
  rm -rf app.old
  if [[ -d app ]]; then mv app app.old; fi
  mv app.new app
  rm -rf app.old

  bash app/deploy/init-secrets.sh
  cd app

  echo "Building images…"
  docker build --pull --target migrator -t seo-studio-migrate:latest .
  docker build --pull --target runner -t seo-studio-app:latest .

  echo "Restarting…"
  local compose=(docker compose -f deploy/compose.yaml)
  if grep -qs '# BEGIN seo-studio' /etc/haproxy/haproxy.cfg; then
    "${compose[@]}" up -d --no-build --remove-orphans
  else
    # Not routed yet: certificate requests would fail and count against Let's Encrypt's limits.
    "${compose[@]}" up -d --no-build app
    echo "The address isn't routed to this app yet. Run once: sudo bash ~/seo-studio/app/deploy/server-root-setup.sh"
  fi
  "${compose[@]}" ps --format 'table {{.Service}}\t{{.Status}}'

  # Remove this app's replaced images only (other projects on the server are left alone).
  docker image prune -f --filter "label=org.opencontainers.image.title=seo-studio" > /dev/null

  # Keep the installed copy of this script in step with the code. A rename gives it a new file,
  # so the copy bash is running right now isn't modified.
  install -m 700 deploy/server-deploy.sh "$base/server-deploy.sh.new"
  mv "$base/server-deploy.sh.new" "$base/server-deploy.sh"
  echo "Deployed."
}

main "$@"
exit
