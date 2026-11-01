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
const ddmm = (iso) => { const [, m, d] = iso.split("-"); return d + m; };

// Lien de recherche Aviasales : ORIGIN+DDMM(aller)+DEST+DDMM(retour)+nbPax
function flightLink(d) {
  const path = `${fares.origin}${ddmm(d.depart)}${d.iata}${ddmm(d.retour)}1`;
  const base = `https://www.aviasales.com/search/${path}`;
  return MARKER ? `${base}?marker=${MARKER}` : base;
}
const hotelLink = (city) => {
  const base = `https://search.hotellook.com/?destination=${encodeURIComponent(city)}`;
  return MARKER ? `${base}&marker=${MARKER}` : base;
};

const lines = fares.deals.map((d, i) =>
  `${i + 1}. ${d.city} — ✈️ ${flightLink(d)}`);

const block =
`\n\n━━━━━━━━━━━━━━━\n🎟️ RÉSERVE CES VOLS (prix live) :\n${lines.join("\n")}\n` +
`🏨 Hôtels pas chers : ${hotelLink(fares.deals[0].city)}\n` +
(MARKER ? "" : "\n⚠️ (liens non trackés — ajoute TRAVELPAYOUTS_MARKER dans .env pour toucher les commissions)\n") +
`━━━━━━━━━━━━━━━\n` +
`Liens affiliés : si tu réserves via ces liens, tu soutiens la chaîne sans payer plus cher. 🙏`;

// évite les doublons si relancé
script.description = script.description.split("\n\n━━━━━━━━━━━━━━━")[0] + block;
writeFileSync(join(ROOT, "data", "script.json"), JSON.stringify(script, null, 2));
console.log(MARKER ? "Liens affiliés injectés (trackés)." : "Liens injectés (placeholders, pas de marker).");
