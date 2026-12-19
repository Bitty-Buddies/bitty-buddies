#!/usr/bin/env bash
# Posts an embed to the right Discord news channel through Bitty Bot:
#   discord-post.sh <announcement|update|fix> <embed.json>
# GitHub's own sign-in token proves the post comes from this repo, so no secret is needed.
# If Bitty Bot can't take it, it falls back to the #updates webhook so nothing is lost.
set -euo pipefail
KIND="$1"; EMBED="$2"
SERVER="https://bitty-admin.reece-feetenby.workers.dev"
if [ -n "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" ]; then
  OIDC="$(curl -fsS -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=bitty-news" | jq -r .value)"
  jq -n --arg k "$KIND" --slurpfile e "$EMBED" '{ kind: $k, embeds: $e }' > publish.json
  if curl -fsS -H "Authorization: Bearer $OIDC" -H "Content-Type: application/json" -d @publish.json "$SERVER/discord/publish"; then echo; echo "Posted to $KIND"; exit 0; fi
  echo "Bitty Bot couldn't post it; using the webhook instead"
fi
if [ -z "${WEBHOOK:-}" ]; then echo "No webhook either; skipping"; exit 0; fi
jq -n --slurpfile e "$EMBED" '{ username: "Bitty Buddies", avatar_url: "https://bitty-buddies.github.io/icon.png", embeds: $e }' > webhook.json
curl -fsS -H "Content-Type: application/json" -d @webhook.json "$WEBHOOK"
