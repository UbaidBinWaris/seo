#!/usr/bin/env bash
# One-time setup (run again to replace the key) for deploying on every push to main.
#   - Creates an SSH key only for GitHub Actions. On the server it may run nothing but
#     ~/seo-studio/server-deploy.sh: no shell, no port forwarding.
#   - Saves the key and the server's address as encrypted secrets in the repository's "production"
#     environment, which only the main branch can use.
#   - Never prints the private key and deletes the local copy when done.
# Needs: gh logged in with admin rights on the repository, SSH access to the server, and one manual
# deploy first (deploy/deploy.sh) so the server-side script exists.
# Usage: deploy/setup-github-deploy.sh [ssh-host] [owner/repo]
set -euo pipefail

host="${1:-scanova}"
cd "$(dirname "$0")/.."
repo="${2:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
comment="seo-studio-github-actions"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ssh-keygen -q -t ed25519 -N '' -C "$comment" -f "$tmp/key"

# The server's address as SSH resolves it, and its host key, read over the already-trusted connection.
ssh_option() { ssh -G "$host" | awk -v key="$1" '$1 == key { print $2; exit }'; }
address=$(ssh_option hostname)
port=$(ssh_option port)
user=$(ssh_option user)
host_key=$(ssh "$host" 'cat /etc/ssh/ssh_host_ed25519_key.pub' | awk '{ print $1, $2 }')
if [[ "$port" == 22 ]]; then known_hosts="$address $host_key"; else known_hosts="[$address]:$port $host_key"; fi

# Authorize the key on the server, replacing any earlier GitHub Actions key. Your own keys are kept,
# and the script stops if their number would change.
ssh "$host" "bash -s -- $(printf '%q ' "$(cat "$tmp/key.pub")" "$comment")" <<'REMOTE'
set -euo pipefail
pub="$1" comment="$2"
keys="$HOME/.ssh/authorized_keys"
umask 077
mkdir -p "$HOME/.ssh"
touch "$keys"
[[ -x "$HOME/seo-studio/server-deploy.sh" ]] || { echo "Run deploy/deploy.sh once first." >&2; exit 1; }
cp -p "$keys" "$keys.bak.seo-studio"
grep -v -- " $comment\$" "$keys" > "$keys.new" || [[ $? -eq 1 ]]
before=$(grep -cv -- " $comment\$" "$keys" || true)
after=$(grep -cv -- " $comment\$" "$keys.new" || true)
[[ "$before" == "$after" ]] || { rm -f "$keys.new"; echo "Key count mismatch; authorized_keys left unchanged." >&2; exit 1; }
printf 'command="%s",restrict %s\n' "$HOME/seo-studio/server-deploy.sh" "$pub" >> "$keys.new"
cat "$keys.new" > "$keys"
rm -f "$keys.new"
echo "Server: GitHub Actions key authorized. It can only run ~/seo-studio/server-deploy.sh."
REMOTE

# Environment that only the main branch may deploy from.
gh api -X PUT "repos/$repo/environments/production" --input - > /dev/null <<'JSON'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
JSON
if ! gh api "repos/$repo/environments/production/deployment-branch-policies" --jq '.branch_policies[].name' | grep -qx main; then
  gh api -X POST "repos/$repo/environments/production/deployment-branch-policies" -f name=main -f type=branch > /dev/null
fi

# gh encrypts each value on this computer before sending it to GitHub.
gh secret set DEPLOY_SSH_KEY --env production --repo "$repo" < "$tmp/key"
printf '%s' "$known_hosts" | gh secret set DEPLOY_KNOWN_HOSTS --env production --repo "$repo"
printf '%s' "$address" | gh secret set DEPLOY_HOST --env production --repo "$repo"
printf '%s' "$port" | gh secret set DEPLOY_PORT --env production --repo "$repo"
printf '%s' "$user" | gh secret set DEPLOY_USER --env production --repo "$repo"
echo "GitHub: secrets saved in the production environment of $repo (main branch only)."
