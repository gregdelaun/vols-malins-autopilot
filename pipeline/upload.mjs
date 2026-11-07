// Upload out/video.mp4 sur YouTube (titre/description/tags depuis data/script.json).
// Auth : secrets/client_secret.json + refresh token.
//  - local : secrets/token.json (créé par auth.mjs)
//  - CI    : variables d'env YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN
// Par défaut la vidéo est publiée en "private" tant que l'app OAuth n'est pas vérifiée.
import { readFileSync, existsSync, createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { google } from "googleapis";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, "..");
const script = JSON.parse(readFileSync(join(ROOT, "data", "script.json"), "utf8"));
const VIDEO = join(ROOT, "out", "video.mp4");
const PRIVACY = process.env.YT_PRIVACY || "private"; // private | unlisted | public

function oauthClient() {
  let client_id = process.env.YT_CLIENT_ID, client_secret = process.env.YT_CLIENT_SECRET;
  let refresh_token = process.env.YT_REFRESH_TOKEN;
  if (!client_id) {
    const cred = JSON.parse(readFileSync(join(ROOT, "secrets", "client_secret.json"), "utf8"));
    ({ client_id, client_secret } = cred.installed || cred.web);
  }
  if (!refresh_token && existsSync(join(ROOT, "secrets", "token.json"))) {
    refresh_token = JSON.parse(readFileSync(join(ROOT, "secrets", "token.json"), "utf8")).refresh_token;
  }
  if (!refresh_token) throw new Error("Pas de refresh token. Lance d'abord: node pipeline/auth.mjs");
  const o = new google.auth.OAuth2(client_id, client_secret);
  o.setCredentials({ refresh_token });
  return o;
}

if (!existsSync(VIDEO)) { console.error("out/video.mp4 introuvable — lance le rendu d'abord."); process.exit(1); }

const yt = google.youtube({ version: "v3", auth: oauthClient() });
const tags = [
  "Charleroi", "aéroport Charleroi", "Brussels South Charleroi", "Belgique",
  "vols pas chers", "bons plans Belgique", "voyage pas cher", "Ryanair",
  "bons plans voyage", "vol depuis la Belgique", "weekend pas cher",
];
// Tag du thème du Short (lu par le bilan hebdo pour comparer les thèmes)
try {
  const k = JSON.parse(readFileSync(join(ROOT, "data", "fares.json"), "utf8")).angle?.key;
  if (k) tags.push(`theme-${k}`);
} catch { /* pas de thème */ }

console.log(`Upload "${script.title}" (${PRIVACY})…`);
const res = await yt.videos.insert({
  part: ["snippet", "status"],
  requestBody: {
    snippet: {
      title: script.title.slice(0, 100), description: script.description, tags, categoryId: "19", // 19 = Travel & Events
      defaultLanguage: "fr", defaultAudioLanguage: "fr",
    },
    status: { privacyStatus: PRIVACY, selfDeclaredMadeForKids: false },
  },
  media: { body: createReadStream(VIDEO) },
});
const videoId = res.data.id;
console.log(`✓ en ligne : https://youtu.be/${videoId}  (statut ${PRIVACY})`);

// Miniature personnalisée si présente
const THUMB = join(ROOT, "out", "thumb.jpg");
if (existsSync(THUMB)) {
  try {
    await yt.thumbnails.set({ videoId, media: { body: createReadStream(THUMB) } });
    console.log("✓ miniature appliquée");
  } catch (e) { console.warn("⚠ miniature non appliquée:", e.message); }
}
