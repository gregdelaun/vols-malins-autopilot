#!/usr/bin/env bash
# Pipeline complet : données → script → affiliation → photos → voix → sous-titres → vidéo
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] && set -a && . ./.env && set +a

CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
RENDER_FLAGS="--concurrency=2"
# Local macOS : Chrome système (le headless de Remotion crashe ici). CI Linux : Remotion gère seul.
[ -x "$CHROME" ] && RENDER_FLAGS="$RENDER_FLAGS --browser-executable=$CHROME"

echo "① Vols…"        && node pipeline/fetch.mjs
echo "② Script…"      && node pipeline/script.mjs
echo "③ Affiliation…" && node pipeline/affiliate.mjs
echo "④ Photos…"      && node pipeline/photos.mjs
echo "⑤ Voix…"        && node pipeline/tts.mjs
echo "⑥ Sous-titres…" && node pipeline/captions.mjs
echo "⑦ Rendu…"       && npx remotion render src/index.ts Deals out/video.mp4 $RENDER_FLAGS
npx remotion still src/index.ts Thumbnail out/thumb.jpg $RENDER_FLAGS
echo "✅ out/video.mp4 + thumb.jpg prêts"
[ "${UPLOAD:-0}" = "1" ] && { echo "⑧ Upload YouTube…"; node pipeline/upload.mjs; }
