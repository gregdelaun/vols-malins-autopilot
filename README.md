# YouTube auto — « Vols pas chers depuis Charleroi »

Chaîne YouTube 100 % automatisée, sans visage. Chaque vidéo est générée à partir de
**vraies offres de vols** (API publique Ryanair) → script IA → voix off → vidéo verticale (Short).

## Lancer
```bash
./run.sh          # pipeline complet → out/video.mp4
```

## Étapes (pipeline/)
| Étape | Fichier | Sortie | Fournisseur |
|------|---------|--------|-------------|
| ① Données | `fetch.mjs` | `data/fares.json` | API Ryanair (gratuit) |
| ② Script | `script.mjs` | `data/script.json` | Gemini Flash → Claude → template |
| ③ Voix | `tts.mjs` | `public/audio/*.wav` | macOS `say` → ElevenLabs si clé |
| ④ Vidéo | `src/` (Remotion) | `out/video.mp4` | Remotion + Chrome |

## Clés (.env, git-ignoré)
- `GEMINI_API_KEY` — script (gratuit, défaut)
- `ANTHROPIC_API_KEY` — script (secours)
- `ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID` — voix pro (recommandé avant publication)

## À faire pour passer en prod
1. **Voix** : brancher ElevenLabs (la voix macOS suffit pour tester, pas pour publier).
2. **Upload YouTube** : OAuth + audit API Google (quelques semaines — à lancer en 1er).
3. **Automatisation** : GitHub Actions `cron` hebdo (le rendu Remotion tourne en CI Linux).
4. **Miniature** : composition Remotion `<Still>` dédiée.
5. **Monétisation** : liens d'affiliation (Kiwi/Booking) en description dès la 1re vidéo.

## Notes
- Rendu local via **Google Chrome système** (`--browser-executable`) : le Chrome headless
  de Remotion crashe sur cette machine (ICU / Node 25).
- Prix hors bagages — le disclaimer est déjà dans la description générée.

## Automatisation & monétisation (ajout 1/11)
- `pipeline/affiliate.mjs` : injecte des liens Aviasales/Hotellook (marker Travelpayouts) dans la description.
- `pipeline/auth.mjs` : **à lancer une fois par toi** → `node pipeline/auth.mjs`, te connecter, coller le code → `secrets/token.json`.
- `pipeline/upload.mjs` : upload YouTube (privé par défaut tant que l'app OAuth n'est pas vérifiée). `UPLOAD=1 ./run.sh` pour publier.
- `.github/workflows/daily.yml` : rendu + upload chaque jour 07:00 UTC (CI Linux, pas de bug Chrome).

### Secrets GitHub à créer (Settings → Secrets and variables → Actions)
`GEMINI_API_KEY`, `PIXABAY_API_KEY`, `TRAVELPAYOUTS_MARKER`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`.
Variable optionnelle `YT_PRIVACY` = `public` une fois l'app vérifiée.

### État Google Cloud (fait le 1/11)
Projet `youtube-autopilot-513410`, API YouTube Data v3 activée, écran OAuth (External/Testing),
client Desktop créé (secret dans secrets/client_secret.json, git-ignoré), test user ajouté.
