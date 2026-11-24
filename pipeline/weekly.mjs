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

// --- Comparatif A/B (14 derniers jours) : rétention + abonnés gagnés par vidéo via YouTube Analytics ---
const D14 = 14 * 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10);
const an = {};
try {
  const ya = google.youtubeAnalytics({ version: "v2", auth: oauthClient() });
  const r = await ya.reports.query({ ids: "channel==MINE", startDate: iso(now - D14 - 864e5), endDate: iso(now),
    dimensions: "video", metrics: "views,averageViewPercentage,subscribersGained", sort: "-views", maxResults: 100 });
  for (const [id, , pct, subs] of r.data.rows || []) an[id] = { pct, subs };
} catch (e) { console.warn("Analytics indisponible :", e.message); }
const originOf = (r) => (/depuis paris|\(paris\)|paris sous|marre de paris|vol paris|ce vol paris/i.test(r.title) ? "Paris" : "Charleroi");
// Expériences en cours : une nouveauté à la fois, comparée aux Shorts d'avant sur la même fenêtre de 14 jours.
const EXPERIMENTS = [
  { name: "Outro « A ou B ? Dis-le en commentaire »", since: "2026-11-24", metric: "💬 commentaires et vues" },
];
const shorts14 = rows.filter((r) => /#shorts/i.test(r.title) && now - Date.parse(r.date) < D14);
const agg = (list) => {
  const n = list.length || 1, sum = (f) => list.reduce((a, r) => a + f(r), 0);
  const withPct = list.filter((r) => an[r.id]);
  return { n: list.length, views: Math.round(sum((r) => r.views) / n), com: (sum((r) => r.comments) / n).toFixed(1),
    likes: (sum((r) => r.likes) / n).toFixed(1),
    pct: withPct.length ? Math.round(withPct.reduce((a, r) => a + an[r.id].pct, 0) / withPct.length) + " %" : "–",
    subs: withPct.reduce((a, r) => a + an[r.id].subs, 0) };
};
const line = (label, list) => { const g = agg(list); return `| ${label} | ${g.n} | **${g.views}** | ${g.pct} | ${g.com} | ${g.likes} | ${g.subs} |`; };
const HEAD = "| | Shorts | Vues moy. | Regardé (moy.) | 💬 moy. | 👍 moy. | Abonnés gagnés |\n|---|---|---|---|---|---|---|";
const verdict = (a, b, la, lb) => {
  if (a.n < 3 || b.n < 3) return "⏳ Pas assez de Shorts pour conclure (il en faut au moins 3 de chaque côté).";
  const d = b.views ? Math.round((a.views / b.views - 1) * 100) : 0;
  return Math.abs(d) < 15 ? `🤝 Égalité sur les vues (${d > 0 ? "+" : ""}${d} %).` : `🏆 ${d > 0 ? la : lb} gagne sur les vues (${d > 0 ? "+" : ""}${d} % pour ${la}).`;
};
const paris = shorts14.filter((r) => originOf(r) === "Paris"), crl = shorts14.filter((r) => originOf(r) === "Charleroi");
const themes14 = [...new Set(shorts14.map((r) => r.theme))].map((t) => [t, shorts14.filter((r) => r.theme === t)])
  .sort((a, b) => agg(b[1]).views - agg(a[1]).views);
const abMd = `### 🧪 Comparatif (Shorts des 14 derniers jours)
**Paris ou Charleroi ?** ${verdict(agg(paris), agg(crl), "Paris", "Charleroi")}
${HEAD}
${line("Paris", paris)}
${line("Charleroi", crl)}

**Quel format ?**
${HEAD}
${themes14.map(([t, l]) => line(t, l)).join("\n")}

${EXPERIMENTS.map((x) => { const A = shorts14.filter((r) => r.date >= x.since), B = shorts14.filter((r) => r.date < x.since);
  return `**Test : ${x.name}** (depuis le ${x.since}, à juger sur ${x.metric}) — ${verdict(agg(A), agg(B), "le nouveau format", "l'ancien format")}\n${HEAD}\n${line("Nouveau", A)}\n${line("Avant", B)}`; }).join("\n\n")}
`;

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

${abMd}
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
