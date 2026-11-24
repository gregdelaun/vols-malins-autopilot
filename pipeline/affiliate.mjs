// Injecte des liens d'affiliation dans data/script.json (description).
// Travelpayouts : marker TRAVELPAYOUTS_MARKER (env). Génère un lien de recherche de
// vol Aviasales par destination (tracké) + un lien hôtels. Sans marker : placeholders.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, "..");
const fares = JSON.parse(readFileSync(join(ROOT, "data", "fares.json"), "utf8"));
const script = JSON.parse(readFileSync(join(ROOT, "data", "script.json"), "utf8"));

const MARKER = process.env.TRAVELPAYOUTS_MARKER || "";
const TELEGRAM = process.env.SITE_TELEGRAM || "https://t.me/volsmalinsbe"; // canal bons plans
const ddmm = (iso) => { const [, m, d] = iso.split("-"); return d + m; };

// Lien de recherche Aviasales : ORIGIN+DDMM(aller)+DEST+DDMM(retour)+nbPax
function flightLink(d) {
  const path = `${fares.origin}${ddmm(d.depart)}${d.iata}${ddmm(d.retour)}1`;
  const base = `https://www.aviasales.com/search/${path}`;
  return MARKER ? `${base}?marker=${MARKER}.yt` : base;
}
const hotelLink = (city) => {
  const base = `https://search.hotellook.com/?destination=${encodeURIComponent(city)}`;
  return MARKER ? `${base}&marker=${MARKER}.yt` : base;
};

const hotelLines = fares.deals.map((d, i) =>
  `${i + 1}. ${d.city} 👉 ${hotelLink(d.city)}`);
const flightLines = fares.deals.map((d, i) =>
  `${i + 1}. ${d.city} 👉 ${flightLink(d)}`);

// --- FRONT-LOAD : CTA + meilleur lien dès les 3 premières lignes (seules visibles
//     avant "…plus" sur YouTube) → maximise le taux de clic affilié. ---
const best = fares.deals[0];
const front =
`🔗 Tous les liens (cliquables) : volsmalins.be/go — aussi en haut de la chaîne\n` +
`✈️ Top du moment : ${best.city} dès ${Math.round(best.total)}€ aller-retour 👉 ${flightLink(best)}\n` +
`📣 Bons plans en avant-première sur Telegram 👉 ${TELEGRAM}\n` +
`━━━━━━━━━━━━━━━\n\n`;

const block =
`\n\n━━━━━━━━━━━━━━━\n` +
`🏨 OÙ DORMIR PAS CHER (compare les meilleurs prix hôtels) :\n${hotelLines.join("\n")}\n\n` +
`✈️ RÉSERVE TON VOL (prix en direct) :\n${flightLines.join("\n")}\n` +
(MARKER ? "" : "\n⚠️ (liens non trackés — ajoute TRAVELPAYOUTS_MARKER dans .env)\n") +
`━━━━━━━━━━━━━━━\n` +
`📣 Rejoins le canal Telegram pour les bons plans en avant-première : ${TELEGRAM}\n` +
(process.env.SHORT === "1" ? "" : `🗓️ Où partir mois par mois (tous les prix) : https://volsmalins.be/ou-partir/\n`) +
`💡 Astuce : réserve ton vol ET ton hôtel via les liens ci-dessus — mêmes prix pour toi, et tu soutiens la chaîne. 🙏`;

// Repart d'une description propre (retire un éventuel front/bloc déjà injecté si relancé)
let base = script.description
  .replace(/^(👉 RÉSERVE CES VOLS|🔗 Tous les liens)[\s\S]*?━━━━━━━━━━━━━━━\n\n/, "")  // ancien front-load
  .split("\n\n━━━━━━━━━━━━━━━\n🏨")[0]                              // ancien bloc liens
  .trim();

script.description = front + base + block;
writeFileSync(join(ROOT, "data", "script.json"), JSON.stringify(script, null, 2));
console.log(MARKER ? "Liens affiliés injectés (trackés)." : "Liens injectés (placeholders, pas de marker).");
