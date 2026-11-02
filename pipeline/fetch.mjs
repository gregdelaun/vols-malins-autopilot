// Collecte les meilleures offres de vols aller-retour au départ de Charleroi (CRL)
// via l'API publique Ryanair. Écrit data/fares.json
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dir, "..", "data", "fares.json");

// Aéroports supportés (bases Ryanair). Ajouter une ligne = un nouvel aéroport.
const AIRPORTS = {
  CRL: { name: "Bruxelles-Charleroi", city: "Charleroi", lat: 50.459, lon: 4.453, market: "fr-be", lang: "fr" },
  BVA: { name: "Paris-Beauvais", city: "Paris", lat: 49.454, lon: 2.113, market: "fr-fr", lang: "fr" },
  EIN: { name: "Eindhoven", city: "Eindhoven", lat: 51.450, lon: 5.374, market: "nl-nl", lang: "nl" },
  NRN: { name: "Weeze (Düsseldorf)", city: "Weeze", lat: 51.602, lon: 6.142, market: "de-de", lang: "de" },
  LIL: { name: "Lille", city: "Lille", lat: 50.563, lon: 3.089, market: "fr-fr", lang: "fr" },
  LUX: { name: "Luxembourg", city: "Luxembourg", lat: 49.627, lon: 6.211, market: "fr-fr", lang: "fr" },
};
const ORIGIN = process.env.ORIGIN_IATA || "CRL";
const A = AIRPORTS[ORIGIN] || AIRPORTS.CRL;
const TODAY = new Date();
const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (n) => { const d = new Date(TODAY); d.setDate(d.getDate() + n); return d; };

const url =
  `https://www.ryanair.com/api/farfnd/v4/roundTripFares?` +
  new URLSearchParams({
    departureAirportIataCode: ORIGIN,
    outboundDepartureDateFrom: fmt(addDays(3)),
    outboundDepartureDateTo: fmt(addDays(45)),
    inboundDepartureDateFrom: fmt(addDays(3)),
    inboundDepartureDateTo: fmt(addDays(60)),
    durationFrom: "2",
    durationTo: "5",
    market: A.market,
    language: A.lang,
    currency: "EUR",
    limit: "16",
  });

const res = await fetch(url, {
  headers: {
    "User-Agent": "Mozilla/5.0",
    "Accept": "application/json",
  },
});
if (!res.ok) { console.error("HTTP", res.status); process.exit(1); }
const json = await res.json();

const deals = (json.fares || [])
  .map((f) => {
    const o = f.outbound, i = f.inbound;
    const total = (o?.price?.value ?? 0) + (i?.price?.value ?? 0);
    return {
      city: o.arrivalAirport.city.name,
      country: o.arrivalAirport.countryName,
      iata: o.arrivalAirport.iataCode,
      priceOut: o.price.value,
      priceIn: i?.price?.value ?? null,
      total: Math.round(total * 100) / 100,
      depart: o.departureDate.slice(0, 10),
      retour: i?.departureDate?.slice(0, 10) ?? null,
    };
  })
  .filter((d) => d.priceIn !== null && d.total > 0)
  // garde la meilleure offre par destination
  .reduce((acc, d) => {
    if (!acc[d.iata] || d.total < acc[d.iata].total) acc[d.iata] = d;
    return acc;
  }, {});

// Nombre de destinations mises en avant.
//  - mode Short (SHORT=1) : 3 destinations → vidéo courte (~30-40s), idéale pour le feed Shorts.
//  - mode long : 8 (défaut historique).
const pool = Object.values(deals).sort((a, b) => a.total - b.total);
const SHORT = process.env.SHORT === "1";
const COUNT = parseInt(process.env.DEALS_COUNT || (SHORT ? "3" : "8"), 10);

let top;
if (SHORT) {
  // Rotation quotidienne : un trio DIFFÉRENT chaque jour, pris parmi les ~12 meilleures
  // offres → chaque Short est unique (pas de duplication = pas de bruit sur la chaîne).
  const POOL = pool.slice(0, Math.min(12, pool.length));
  const dayIdx = Math.floor(Date.now() / 864e5); // index du jour (epoch/jour)
  // Le vol LE MOINS CHER est toujours en tête (hook fort chaque jour) ; les autres
  // destinations tournent jour après jour → contenu unique sans perdre l'accroche prix.
  const picked = POOL.length ? [POOL[0]] : [];
  const rest = POOL.slice(1);
  const start = rest.length ? (dayIdx * (COUNT - 1)) % rest.length : 0;
  for (let k = 0; k < COUNT - 1 && picked.length < POOL.length; k++) {
    picked.push(rest[(start + k) % rest.length]);
  }
  // dédoublonne (si POOL < COUNT) et re-trie par prix pour un classement propre
  top = picked.filter((d, i, a) => a.findIndex((x) => x.iata === d.iata) === i)
              .sort((a, b) => a.total - b.total);
} else {
  top = pool.slice(0, COUNT);
}

const payload = {
  origin: ORIGIN,
  originName: A.name,
  originCity: A.city,
  origin_lat: A.lat,
  origin_lon: A.lon,
  market: A.market,
  lang: A.lang,
  generatedAt: new Date().toISOString(),
  weekLabel: new Intl.DateTimeFormat(A.market, { day: "numeric", month: "long" }).format(TODAY),
  deals: top,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(`OK ${top.length} destinations, dès ${top[0]?.total}€ A/R (${top[0]?.city})`);
