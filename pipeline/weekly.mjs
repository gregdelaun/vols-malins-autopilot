// Bilan hebdo VolsMalins : vues par Short et par THÈME, abonnés YouTube, abonnés Telegram,
// alertes prix envoyées. Publié en issue GitHub (→ notification mail au propriétaire du repo).
// Auth YouTube = même refresh token que l'upload (scope youtube.readonly déjà accordé).
import { google } from "googleapis";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
function oauthClient() {
  let client_id = process.env.YT_CLIENT_ID, client_secret = process.env.YT_CLIENT_SECRET;
  let refresh_token = process.env.YT_REFRESH_TOKEN;
  if (!client_id) ({ client_id, client_secret } = (j => j.installed || j.web)(JSON.parse(readFileSync(join(ROOT, "secrets", "client_secret.json"), "utf8"))));
  if (!refresh_token && existsSync(join(ROOT, "secrets", "token.json"))) refresh_token = JSON.parse(readFileSync(join(ROOT, "secrets", "token.json"), "utf8")).refresh_token;
  const o = new google.auth.OAuth2(client_id, client_secret); o.setCredentials({ refresh_token }); return o;
}
const yt = google.youtube({ version: "v3", auth: oauthClient() });

const ch = (await yt.channels.list({ part: ["statistics", "contentDetails"], mine: true })).data.items[0];
const uploads = ch.contentDetails.relatedPlaylists.uploads;
const ids = (await yt.playlistItems.list({ part: ["contentDetails"], playlistId: uploads, maxResults: 50 })).data.items.map((i) => i.contentDetails.videoId);
const vids = (await yt.videos.list({ part: ["snippet", "statistics"], id: ids })).data.items;

const themeOf = (v) => {
  const t = (v.snippet.tags || []).find((x) => x.startsWith("theme-"));
  if (t) return t.slice(6);
  const ti = v.snippet.title.toLowerCase();
  if (ti.includes("🚨")) return "alerte";
  if (/pluie|drache|soleil|grisaille/.test(ti)) return "soleil";
  if (/foule|pépite|inconnu|connaît/.test(ti)) return "pepites";
  if (/week-end|resto/.test(ti) && ti.includes("#shorts")) return "weekend";
  return ti.includes("#shorts") ? "ancien format" : "vidéo longue";
};
const now = Date.now(), WEEK = 7 * 864e5;
const rows = vids.map((v) => ({
  title: v.snippet.title, date: v.snippet.publishedAt.slice(0, 10), theme: themeOf(v), id: v.id,
  views: +v.statistics.viewCount || 0, likes: +v.statistics.likeCount || 0, comments: +v.statistics.commentCount || 0,
  recent: now - Date.parse(v.snippet.publishedAt) < WEEK,
})).sort((a, b) => b.date.localeCompare(a.date));

const byTheme = {};
for (const r of rows) { const t = (byTheme[r.theme] ||= { n: 0, views: 0 }); t.n++; t.views += r.views; }
const themeLines = Object.entries(byTheme).sort((a, b) => b[1].views / b[1].n - a[1].views / a[1].n)
  .map(([k, t]) => `| ${k} | ${t.n} | ${t.views} | **${Math.round(t.views / t.n)}** |`);

// Telegram (abonnés du canal) + alertes prix envoyées (repo public vols-seo)
let tg = "?"; // page publique du canal (pas besoin de token)
try { const h = await (await fetch("https://t.me/volsmalinsbe")).text(); tg = (h.match(/tgme_page_extra">([\d\s]+)/) || [])[1]?.trim() || "?"; } catch {}
let alerts = [];
try {
  const s = await (await fetch("https://raw.githubusercontent.com/gregdelaun/vols-seo/main/data/alerts_sent.json")).json();
  alerts = Object.entries(s).filter(([, v]) => now - Date.parse(v.date) < WEEK).map(([k, v]) => `${k.split("-")[1]} ${v.price}€ (${v.date})`);
} catch {}

const best = rows.filter((r) => r.recent).sort((a, b) => b.views - a.views)[0];
const st = ch.statistics;
const md = `## 📊 Bilan hebdo VolsMalins — ${new Date().toISOString().slice(0, 10)}

**YouTube** : ${st.subscriberCount} abonnés · ${st.viewCount} vues au total · ${st.videoCount} vidéos
**Telegram** @volsmalinsbe : ${tg} abonnés
**Alertes prix envoyées (7 j)** : ${alerts.length ? alerts.join(", ") : "aucune"}
${best ? `**Meilleur Short de la semaine** : [${best.title}](https://youtu.be/${best.id}) — ${best.views} vues (thème ${best.theme})` : ""}

### Vues moyennes par thème (toutes vidéos)
| Thème | Vidéos | Vues | Moy. / vidéo |
|---|---|---|---|
${themeLines.join("\n")}

### Toutes les vidéos
| Date | Thème | Vues | 👍 | 💬 | Titre |
|---|---|---|---|---|---|
${rows.map((r) => `| ${r.date} | ${r.theme} | ${r.views} | ${r.likes} | ${r.comments} | [${r.title.replace(/\|/g, "/")}](https://youtu.be/${r.id}) |`).join("\n")}

💰 Clics/revenus affiliés : [dashboard Travelpayouts](https://app.travelpayouts.com/dashboard)
`;
writeFileSync(join(ROOT, "out", "weekly.md"), md);
console.log(md);
