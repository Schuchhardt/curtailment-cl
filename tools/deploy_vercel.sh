#!/usr/bin/env bash
# Deploy web/dist, data included, to an existing Vercel project with the official CLI.
#
#   VERCEL_TOKEN=... VERCEL_ORG_ID=team_... VERCEL_PROJECT_ID=prj_... tools/deploy_vercel.sh
#
# The findings are not public until the Coordinador was offered a review, so this stops unless Vercel Authentication covers
# every address of the project. Set RELEASE_APPROVED=true only once the release is approved.
set -euo pipefail
: "${VERCEL_TOKEN:?}" "${VERCEL_ORG_ID:?}" "${VERCEL_PROJECT_ID:?}"
cd "$(dirname "$0")/../web/dist"
[ -f data/overview.json ] || { echo "web/dist has no data: run the export and npm run build first" >&2; exit 1; }
scope=$(curl -fsS -H "Authorization: Bearer $VERCEL_TOKEN" \
  "https://api.vercel.com/v9/projects/$VERCEL_PROJECT_ID?teamId=$VERCEL_ORG_ID" |
  python3 -c 'import json, sys; print((json.load(sys.stdin).get("ssoProtection") or {}).get("deploymentType"))')
if [ "$scope" != all ] && [ "${RELEASE_APPROVED:-}" != true ]; then
  echo "the project is not protected at every address (scope: $scope); nothing was uploaded" >&2
  exit 1
fi
# One archive instead of a request per file: Vercel rate-limits the uploads otherwise
npx --yes vercel@latest deploy --prod --yes --archive=tgz --token "$VERCEL_TOKEN"
