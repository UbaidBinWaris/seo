#!/usr/bin/env bash
# One-time root setup on the server for SEO Studio's address.
#   1. HAProxy (port 443): send the hostname to the SEO Studio edge on 127.0.0.1:9444. TLS passes
#      through untouched; PROXY v2 carries the visitor's address so the login limit works per visitor.
#   2. Caddy (port 80): redirect http:// to https://.
#   3. Start the edge container, which then gets its HTTPS certificate.
# Every file is backed up first, checked before it's installed, and left untouched if the check fails.
# Running it again changes nothing.
#
# Usage (on the server): sudo bash ~/seo-studio/app/deploy/server-root-setup.sh
set -euo pipefail

domain="${SEO_DOMAIN:-seo.ubaidbinwaris.com}"
edge_port="${SEO_EDGE_PORT:-9444}"
haproxy_cfg=/etc/haproxy/haproxy.cfg
caddyfile=/etc/caddy/Caddyfile
stamp=$(date +%Y%m%d-%H%M%S)
script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
marker="managed by ${script_dir}/server-root-setup.sh"

[[ $EUID -eq 0 ]] || { echo "Run it with sudo." >&2; exit 1; }

# Installs a checked temp file over a live config, keeping a backup.
install_config() {
  local tmp="$1" target="$2"
  cp -a "$target" "$target.bak.seo-studio-$stamp"
  cat "$tmp" > "$target" # writing into the file keeps its owner and permissions
  rm -f "$tmp"
}

# 1. HAProxy ------------------------------------------------------------------------------------
if grep -q '# BEGIN seo-studio' "$haproxy_cfg"; then
  echo "HAProxy: already set up."
else
  tmp=$(mktemp)
  # Insert the route just before the default_backend line of the TLS frontend (`frontend tls_in`).
  if ! awk -v domain="$domain" -v port="$edge_port" -v marker="$marker" '
    /^(global|defaults|frontend|backend|listen)([[:space:]]|$)/ { in_tls = ($1 == "frontend" && $2 == "tls_in") }
    in_tls && /^[[:space:]]*default_backend[[:space:]]/ && !inserted {
      print "\t# BEGIN seo-studio (" marker ")"
      print "\tuse_backend seo_studio_edge if { req.ssl_sni -i " domain " }"
      print "\t# END seo-studio"
      inserted = 1
    }
    { print }
    END {
      if (!inserted) exit 3
      print "# BEGIN seo-studio backend (" marker ")"
      print "backend seo_studio_edge"
      print "\t# TLS passes through; PROXY v2 carries the client address to the edge."
      print "\tserver seo_studio 127.0.0.1:" port " send-proxy-v2"
      print "# END seo-studio backend"
    }' "$haproxy_cfg" > "$tmp"; then
    rm -f "$tmp"
    echo "HAProxy: couldn't find the default_backend line of 'frontend tls_in'. Nothing changed." >&2
    exit 1
  fi
  if ! haproxy -c -q -f "$tmp"; then
    rm -f "$tmp"
    echo "HAProxy: the new config failed the check. Nothing changed." >&2
    exit 1
  fi
  install_config "$tmp" "$haproxy_cfg"
  systemctl reload haproxy
  echo "HAProxy: $domain now goes to 127.0.0.1:$edge_port (backup: $haproxy_cfg.bak.seo-studio-$stamp)."
fi

# 2. Caddy (http -> https redirect) -------------------------------------------------------------
if grep -q '# BEGIN seo-studio' "$caddyfile"; then
  echo "Caddy: already set up."
else
  tmp=$(mktemp)
  cat "$caddyfile" > "$tmp"
  printf '\n# BEGIN seo-studio (%s)\nhttp://%s {\n\tredir https://{host}{uri} permanent\n}\n# END seo-studio\n' "$marker" "$domain" >> "$tmp"
  if ! caddy validate --adapter caddyfile --config "$tmp" > /dev/null 2>&1; then
    rm -f "$tmp"
    echo "Caddy: the new config failed the check. Nothing changed (HTTPS still works; only the http:// redirect is missing)." >&2
  else
    install_config "$tmp" "$caddyfile"
    if systemctl reload caddy; then
      echo "Caddy: http://$domain now redirects to https:// (backup: $caddyfile.bak.seo-studio-$stamp)."
    else
      cp -a "$caddyfile.bak.seo-studio-$stamp" "$caddyfile"
      systemctl reload caddy || true
      echo "Caddy: reload failed, so the previous Caddyfile was restored." >&2
    fi
  fi
fi

# 3. Edge container -----------------------------------------------------------------------------
# Recreate so Caddy asks for the certificate right away instead of waiting out an earlier retry delay.
docker compose -f "$script_dir/compose.yaml" up -d --no-deps --no-build --force-recreate edge
echo "Edge: started. The HTTPS certificate usually arrives within a minute: https://$domain"
