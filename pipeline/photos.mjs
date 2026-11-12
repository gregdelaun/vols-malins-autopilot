// Télécharge UNE belle photo verticale par destination, VÉRIFIÉE par Gemini Vision.
// Pipeline par ville : Pixabay (8 candidates) → Gemini note/choisit la meilleure qui
// représente vraiment le lieu/pays ET donne envie → download. Fallback : 1re candidate.
// Clé photos : PIXABAY_API_KEY. Vérif : GEMINI_API_KEY (sinon 1re candidate sans vérif).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, "..");
const DIR = join(ROOT, "public", "photos");
mkdirSync(DIR, { recursive: true });

const fares = JSON.parse(readFileSync(join(ROOT, "data", "fares.json"), "utf8"));
const PIXABAY = process.env.PIXABAY_API_KEY;
const GEMINI = process.env.GEMINI_API_KEY;

const CITY_EN = {
  Bergamo: "Bergamo", Ancône: "Ancona", Stockholm: "Stockholm", Bologne: "Bologna",
  Budapest: "Budapest", Barcelone: "Barcelona", Biarritz: "Biarritz", Lanzarote: "Lanzarote",
  Rome: "Rome", Milan: "Milan", Venise: "Venice", Lisbonne: "Lisbon", Séville: "Seville",
  Vienne: "Vienna", Porto: "Porto", Malaga: "Malaga", Valence: "Valencia", Cracovie: "Krakow",
};
const COUNTRY_EN = {
  Italie: "Italy", Suède: "Sweden", Hongrie: "Hungary", Espagne: "Spain", France: "France",
  Portugal: "Portugal", Allemagne: "Germany", Grèce: "Greece", "Royaume-Uni": "United Kingdom",
  Pologne: "Poland", Autriche: "Austria", Croatie: "Croatia",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!PIXABAY) {
  console.log("Pas de PIXABAY_API_KEY → fonds dégradés.");
  writeFileSync(join(ROOT, "data", "photos.json"), JSON.stringify({ hasPhotos: false }, null, 2));
  process.exit(0);
}

// Récupère des candidates Pixabay (dédoublonnées globalement)
const usedIds = new Set();
async function candidates(name, co) {
  const queries = [`${name} ${co}`, `${name} old town`, `${name} landmark`, `${co} travel`];
  const seen = new Map();
  for (const q of queries) {
    const url = `https://pixabay.com/api/?` + new URLSearchParams({
      key: PIXABAY, q, image_type: "photo", orientation: "vertical",
      category: "places,travel,buildings", per_page: "15", safesearch: "true", order: "popular",
    });
    const r = await fetch(url); if (!r.ok) continue;
    const j = await r.json();
    for (const h of j.hits || []) {
      if (!usedIds.has(h.id) && !seen.has(h.id)) {
        seen.set(h.id, { id: h.id, big: h.largeImageURL, preview: h.previewURL, tags: h.tags });
      }
    }
    if (seen.size >= 8) break;
  }
  return [...seen.values()].slice(0, 8);
}

async function toB64(url) {
  const r = await fetch(url);
  return Buffer.from(await r.arrayBuffer()).toString("base64");
}

// Gemini Vision : choisit la meilleure candidate (index) ou -1 si aucune ne convient
async function verify(city, co, cands) {
  const parts = [{
    text:
`Tu sélectionnes la photo d'illustration pour une vidéo voyage sur "${city}" (${co}).
Voici ${cands.length} photos candidates, numérotées de 0 à ${cands.length - 1}.
PRIORITÉ ABSOLUE : la photo doit montrer ${city} elle-même (son architecture, ses monuments, son littoral, ses rues). L'exactitude du lieu prime sur tout.
Choisis l'INDEX de la MEILLEURE photo ainsi :
1. D'abord, ne garde que les photos qui pourraient CRÉDIBLEMENT être prises à ${city}. INTERDIT de choisir une photo d'une AUTRE ville identifiable, même dans le même pays (ex : ne jamais montrer Étretat, le Mont-Saint-Michel ou Paris pour Biarritz ; ni Venise pour Ancône). En cas de doute sur une autre ville célèbre, rejette-la.
2. Parmi les photos crédibles pour ${city}, choisis la PLUS spectaculaire et ENSOLEILLÉE : PRIORITÉ au grand soleil, ciel bleu dégagé, lumière chaude et dorée, couleurs vives (les gens veulent du soleil et des vacances). Préfère vue large, panorama, mer, terrasses, vieille ville baignée de lumière. ÉVITE autant que possible les ciels gris, la pluie, la nuit sombre, les ambiances ternes ou hivernales — sauf si vraiment aucune autre option crédible.
3. Si VRAIMENT aucune photo n'est crédible pour ${city}, alors seulement accepte un paysage générique et NON identifiable de ${co} (nature, côte ou vieille ville anonyme), jamais un monument célèbre d'une autre ville.
4. REJETTE : panneaux/pancartes, cartes, drapeaux, plans, gros plans serrés, intérieurs quelconques, nourriture, photos ternes/floues/génériques, et tout lieu d'un autre pays ou continent.
Donne jusqu'à DEUX index, du meilleur au second, tous deux crédibles pour ${city} (le 2e sert de plan B pour varier). Si une seule convient, renvoie-en une. Si aucune, renvoie [].
Réponds en JSON strict : {"best": [<index>, <index>], "reason": "<court>"}.`,
  }];
  cands.forEach((c, i) => {
    parts.push({ text: `--- Photo ${i} (mots-clés: ${c.tags}) ---` });
    parts.push({ inlineData: { mimeType: "image/jpeg", data: c._b64 } });
  });
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: { "x-goog-api-key": GEMINI, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.2 } }),
    }
  );
  if (!res.ok) throw new Error(`Gemini vision ${res.status}`);
  const j = await res.json();
  const out = JSON.parse(j.candidates[0].content.parts[0].text);
  return out;
}

async function download(url, dest) {
  const r = await fetch(url); writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}

// Photo déjà vérifiée par le site (volsmalins.be, 1280 px horizontale, choisie par Gemini Vision)
async function sitePhoto(iata, file) {
  try {
    const r = await fetch(`https://volsmalins.be/img/hero/${iata}.jpg`);
    if (!r.ok) return false;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length < 5000) return false;
    writeFileSync(file, b); return true;
  } catch { return false; }
}
const SITE_FIRST = process.env.PHOTOS_SITE_FIRST === "1"; // vidéo longue 16:9 : photos horizontales du site

const map = {};
const report = [];
for (const d of fares.deals) {
  const name = CITY_EN[d.city] || d.city;
  const co = COUNTRY_EN[d.country] || d.country;
  const dest = join(DIR, `${d.iata}.jpg`);
  if (SITE_FIRST && await sitePhoto(d.iata, join(DIR, `${d.iata}_0.jpg`))) {
    map[d.iata] = [`photos/${d.iata}_0.jpg`]; report.push({ city: d.city, n: 1, reason: "photo du site" });
    console.log(`✓ ${d.city} — photo du site`); continue;
  }
  try {
    const cands = await candidates(name, co);
    if (!cands.length) { console.log(`✗ ${d.city} (aucune candidate)`); continue; }

    let picks = [cands[0]], reason = "1re candidate (pas de vérif)";
    if (GEMINI) {
      for (const c of cands) c._b64 = await toB64(c.preview);
      try {
        const v = await verify(name, co, cands);
        const idx = (Array.isArray(v.best) ? v.best : [v.best])
          .filter((i) => Number.isInteger(i) && i >= 0 && i < cands.length);
        if (idx.length) { picks = idx.map((i) => cands[i]); reason = v.reason || "ok"; }
        else {
          console.log(`  ⚠ ${d.city}: Gemini n'a validé aucune (${v.reason})`);
          // jamais une photo hors sujet (ex. bouteille d'huile pour « Cork ») : photo du site, sinon fond dégradé
          if (await sitePhoto(d.iata, join(DIR, `${d.iata}_0.jpg`))) { map[d.iata] = [`photos/${d.iata}_0.jpg`]; console.log(`✓ ${d.city} — photo du site (repli)`); }
          else console.log(`✗ ${d.city} — pas de photo fiable → fond dégradé`);
          await sleep(1500); continue;
        }
      } catch (e) { console.log(`  ⚠ vérif ${d.city}: ${e.message}`); }
      await sleep(1500); // respect quota
    }
    // télécharge jusqu'à 2 photos → {iata}_0.jpg, {iata}_1.jpg
    const files = [];
    for (let k = 0; k < Math.min(2, picks.length); k++) {
      const f = join(DIR, `${d.iata}_${k}.jpg`);
      usedIds.add(picks[k].id);
      await download(picks[k].big, f);
      files.push(`photos/${d.iata}_${k}.jpg`);
    }
    map[d.iata] = files;
    report.push({ city: d.city, n: files.length, reason });
    console.log(`✓ ${d.city} — ${files.length} photo(s) — ${reason}`);
  } catch (e) { console.log(`✗ ${d.city}: ${e.message}`); }
}
writeFileSync(join(ROOT, "data", "photos.json"),
  JSON.stringify({ hasPhotos: Object.keys(map).length > 0, provider: "Pixabay+GeminiVision", map, report }, null, 2));
console.log(`OK ${Object.keys(map).length}/${fares.deals.length} photos vérifiées`);
