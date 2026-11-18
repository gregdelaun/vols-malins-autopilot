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

// Anti-doublon : un run programmé ne republie pas si un Short est déjà sorti aujourd'hui
// (ex. lancé à la main plus tôt). SKIP_IF_TODAY=1 posé par le workflow sur les runs « schedule ».
let FARES = {};
try { FARES = JSON.parse(readFileSync(join(ROOT, "data", "fares.json"), "utf8")); } catch { /* pas de fares */ }
const CITY = FARES.originCity || "Charleroi";
const isShort = /#shorts/i.test(script.title || "");
if (process.env.SKIP_IF_TODAY === "1") {
  // par aéroport : un Short « Paris » ne bloque pas le Short « Charleroi » (et la vidéo longue du dimanche non plus)
  const ch = await yt.channels.list({ part: "contentDetails", mine: true });
  const up = ch.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  const items = up ? (await yt.playlistItems.list({ part: "snippet", playlistId: up, maxResults: 10 })).data.items || [] : [];
  const today = new Date().toISOString().slice(0, 10);
  const dup = items.find((i) => (i.snippet.publishedAt || "").slice(0, 10) === today
    && /#shorts/i.test(i.snippet.title) === isShort && i.snippet.title.toLowerCase().includes(CITY.toLowerCase()));
  if (dup) { console.log(`Déjà publié aujourd'hui pour ${CITY} (« ${dup.snippet.title} ») → pas de doublon.`); process.exit(0); }
}
// Heure de sortie fixe (PUBLISH_AT_UTC=HH:MM) : la vidéo est envoyée en privé programmé, YouTube la
// publie à l'heure dite → plus de Shorts qui sortent à 23 h à cause des retards GitHub.
let publishAt = null;
if (PRIVACY === "public" && /^\d{1,2}:\d{2}$/.test(process.env.PUBLISH_AT_UTC || "")) {
  const [h, m] = process.env.PUBLISH_AT_UTC.split(":").map(Number);
  const t = new Date(); t.setUTCHours(h, m, 0, 0);
  if (t - Date.now() > 10 * 60e3) publishAt = t.toISOString();
}
const tags = [
  ...(FARES.origin === "BVA"
    ? ["Paris", "Paris Beauvais", "aéroport Beauvais", "vol depuis Paris", "France"]
    : ["Charleroi", "aéroport Charleroi", "Brussels South Charleroi", "Belgique", "vol depuis la Belgique", "bons plans Belgique"]),
  "vols pas chers", "voyage pas cher", "Ryanair",
  "bons plans voyage", "weekend pas cher",
];
// Tag du thème du Short (lu par le bilan hebdo pour comparer les thèmes) + aéroport
if (FARES.angle?.key) tags.push(`theme-${FARES.angle.key}`);
if (FARES.origin) tags.push(`origin-${FARES.origin}`);

console.log(`Upload "${script.title}" (${publishAt ? `programmé ${publishAt}` : PRIVACY})…`);
const res = await yt.videos.insert({
  part: ["snippet", "status"],
  requestBody: {
    snippet: {
      title: script.title.slice(0, 100), description: script.description, tags, categoryId: "19", // 19 = Travel & Events
      defaultLanguage: "fr", defaultAudioLanguage: "fr",
    },
    status: publishAt
      ? { privacyStatus: "private", publishAt, selfDeclaredMadeForKids: false }
      : { privacyStatus: PRIVACY, selfDeclaredMadeForKids: false },
  },
  media: { body: createReadStream(VIDEO) },
});
const videoId = res.data.id;
console.log(`✓ en ligne : https://youtu.be/${videoId}  (${publishAt ? `sortie programmée ${publishAt}` : `statut ${PRIVACY}`})`);

// Miniature personnalisée si présente
const THUMB = join(ROOT, "out", "thumb.jpg");
if (existsSync(THUMB)) {
  try {
    await yt.thumbnails.set({ videoId, media: { body: createReadStream(THUMB) } });
    console.log("✓ miniature appliquée");
  } catch (e) { console.warn("⚠ miniature non appliquée:", e.message); }
}
