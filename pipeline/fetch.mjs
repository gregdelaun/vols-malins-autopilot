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

// L'API plafonne à ~20 offres par appel → 3 fenêtres de dates fusionnées (plus de choix
// de destinations pour les angles thématiques).
// ⚠️ L'API ne renvoie que ~18 destinations dans l'ordre ALPHABÉTIQUE des codes (A→C),
// pas les moins chères → on interroge PAYS PAR PAYS (arrivalCountryCode) sur 2 fenêtres.
const WINDOWS = [[3, 30], [28, 70]];
async function countriesOf(origin) {
  try {
    const r = await fetch(`https://www.ryanair.com/api/views/locate/searchWidget/routes/en/airport/${origin}`,
      { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } });
    const j = await r.json();
    return [...new Set((Array.isArray(j) ? j : []).map((x) => x.arrivalAirport?.country?.code).filter(Boolean))];
  } catch { return []; }
}
const COUNTRIES = await countriesOf(ORIGIN);
async function fetchWindow([from, to], country) {
  const url =
    `https://www.ryanair.com/api/farfnd/v4/roundTripFares?` +
    new URLSearchParams({
      departureAirportIataCode: ORIGIN,
      outboundDepartureDateFrom: fmt(addDays(from)),
      outboundDepartureDateTo: fmt(addDays(to)),
      inboundDepartureDateFrom: fmt(addDays(from)),
      inboundDepartureDateTo: fmt(addDays(to + 10)),
      durationFrom: "2",
      durationTo: "5",
      market: A.market,
      language: A.lang,
      currency: "EUR",
      limit: "20",
      ...(country ? { arrivalCountryCode: country } : {}),
    });
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" } });
  if (!res.ok) { console.warn("HTTP", res.status, "fenêtre", from, to); return []; }
  return (await res.json()).fares || [];
}
const fares = [];
for (const w of WINDOWS) for (const c of (COUNTRIES.length ? COUNTRIES : [null])) {
  fares.push(...await fetchWindow(w, c));
  await new Promise((r) => setTimeout(r, 250));
}
if (!fares.length) { console.error("Aucune offre Ryanair"); process.exit(1); }

const deals = fares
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

const pool = Object.values(deals).sort((a, b) => a.total - b.total);
const SHORT = process.env.SHORT === "1";
const COUNT = parseInt(process.env.DEALS_COUNT || (SHORT ? "3" : "8"), 10);
const dayIdx = Math.floor(Date.now() / 864e5); // index du jour (epoch/jour)
// Alternance 1 jour sur 2 : « baisse de prix » / thème (soleil en priorité : 96 % de rétention,
// seul Short qui a fait s'abonner). Décalée par aéroport → Charleroi et Paris n'ont pas le même format le même jour.
const THEME_DAY = (dayIdx + (process.env.ORIGIN_IATA === "BVA" ? 1 : 0)) % 2 === 1;
const PAYS = A.market === "fr-be" ? { adj: "belge", en: "en Belgique" } : { adj: "parisienne", en: "à Paris" };

// ANGLES (mode Short) : un thème différent chaque jour → sélection, accroche visuelle,
// couleur et titre différents. Évite que YouTube voie « la même vidéo » tous les jours.
const SUN = new Set(["Espagne", "Portugal", "Maroc", "Grèce", "Malte", "Chypre", "Jordanie", "Égypte", "Tunisie", "Turquie", "Israël"]);
// Espagne du nord = pluie : pas « soleil »
const NORD_ES = new Set(["SDR", "BIO", "OVD", "SCQ", "VGO", "LCG", "ZAZ", "GRO", "REU", "VIT", "PNA", "LEN", "BCN"]);
const FAMOUS = new Set(["BCN", "FCO", "CIA", "MAD", "LIS", "OPO", "DUB", "STN", "BGY", "MXP", "VCE", "TSF", "AGP", "ALC", "PMI",
  "BUD", "PRG", "ATH", "NAP", "MRS", "NCE", "BLQ", "PSA", "KRK", "VIE", "BER", "EDI", "SVQ", "VLC", "RAK", "FAO", "WMI", "MLA"]);
const dow = (iso) => new Date(iso + "T12:00:00Z").getUTCDay(); // 0=dim … 4=jeu, 5=ven
const nights = (d) => (Date.parse(d.retour) - Date.parse(d.depart)) / 864e5;
const ANGLES = [
  { key: "top", line1: `${COUNT} VOLS PAS CHERS`, line2: `DEPUIS ${A.city.toUpperCase()}`, accent: "#4ade80",
    filter: () => true,
    prompt: "Angle : les prix les plus bas du moment. Hook = le choc du prix." },
  { key: "soleil", line1: "MARRE DE LA PLUIE ?", line2: "CAP SUR LE SOLEIL", accent: "#facc15",
    filter: (d) => SUN.has(d.country) && !NORD_ES.has(d.iata),
    prompt: `Angle : fuir la grisaille ${PAYS.adj}, destinations ensoleillées. Hook = la pluie/le froid ${PAYS.en} vs le soleil pas cher. Ambiance chaleur, plage, terrasse.` },
  { key: "weekend", line1: "UN WEEK-END", line2: "AU PRIX D'UN RESTO", accent: "#f472b6",
    filter: (d) => [4, 5, 6].includes(dow(d.depart)) && nights(d) <= 4,
    prompt: `Angle : escapade de week-end (départ jeudi/vendredi, 2-3 nuits) pour moins cher qu'un resto. Hook = comparaison avec le prix d'un resto/d'une soirée ${PAYS.en}.` },
  { key: "pepites", line1: `${COUNT} PÉPITES`, line2: "QUE PERSONNE NE CONNAÎT", accent: "#38bdf8",
    filter: (d) => !FAMOUS.has(d.iata),
    prompt: "Angle : destinations méconnues, hors des sentiers battus, sans les foules. Hook = curiosité (« tu ne connais sûrement pas… »)." },
];

// ALERTE : si le site (vols-seo) a détecté AUJOURD'HUI une vraie baisse de prix sur une route
// depuis Charleroi, le Short du jour devient une alerte (urgence = partage). Données publiques
// du repo vols-seo (alerts_sent.json + price_history.json).
// Anti-répétition : villes déjà en tête d'un Short ces 7 derniers jours (flux RSS public de la chaîne).
// Lanzarote ×3 et Nador ×2 en une semaine faisaient chuter les vues (même vidéo = swipe).
async function recentLeads() {
  try {
    const x = await (await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=UCCOKQxLdQEg7myaYYI6GZZA")).text();
    const since = Date.now() - 7 * 864e5;
    return [...x.matchAll(/<entry>[\s\S]*?<title>([^<]*)<\/title>[\s\S]*?<published>([^<]*)/g)]
      .filter(([, , d]) => Date.parse(d) > since).map(([, t]) => t.toLowerCase());
  } catch { return []; }
}
const RECENT = SHORT ? await recentLeads() : [];
const seen = (city) => RECENT.some((t) => t.includes(String(city).toLowerCase()));

// Le Maroc fait nos meilleures vues (Rabat 614, Marrakech 339, Fès 331) : à baisse comparable, il passe devant.
const boost = (c) => c.pct * (/maroc|morocco/i.test(c.live.country) ? 1.5 : 1);

// Un vol à 112 € « en baisse » n'accroche personne : la tête d'affiche reste un petit prix.
const MAX_LEAD = 75;

async function alertAngle() {
  if (process.env.ANGLE && process.env.ANGLE !== "alerte") return null;
  const RAW = "https://raw.githubusercontent.com/gregdelaun/vols-seo/main/data";
  try {
    const [sent, hist, cat, bl] = await Promise.all(["alerts_sent.json", "price_history.json", "catalog.json", "blurbs.json"]
      .map((f) => fetch(`${RAW}/${f}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    if (!sent || !hist || !cat) return null;
    const today = process.env.ALERT_DATE || fmt(TODAY); // ALERT_DATE = test
    const routes = new Map((cat.routes || []).map((r) => [`${r.origin}-${r.dest}`, r]));
    const cands = Object.entries(sent)
      .filter(([k, v]) => k.startsWith(`${ORIGIN}-`) && v.date === today)
      .map(([k]) => {
        const r = routes.get(k);
        if (!r || !r.roundTrip || r.priceFrom == null || !r.departDate || !r.returnDate) return null;
        // même méthode de prix que l'alerte / la page du site (cohérent avec l'historique)
        const pts = Object.entries(hist.routes?.[k] || {}).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
        const prev = pts.slice(0, -1);
        if (prev.length < 2) return null;
        const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
        const live = {
          city: bl?.[r.dest]?.cityFr || r.destCity, country: bl?.[r.dest]?.countryFr || r.country, iata: r.dest,
          priceOut: null, priceIn: null, total: Math.round(r.priceFrom * 100) / 100,
          depart: r.departDate, retour: r.returnDate,
        };
        return { live, avg, pct: (avg - live.total) / avg };
      })
      .filter((c) => c && c.pct >= 0.15 && !seen(c.live.city) && c.live.total <= MAX_LEAD)
      .sort((a, b) => boost(b) - boost(a));
    if (cands[0]) return { ...cands[0], kind: "alerte" };
    // Pas d'alerte Telegram aujourd'hui → plus grosse VRAIE baisse du jour (≥10 % et ≥4 € sous
    // la moyenne des jours précédents, prix du jour relevé). Les Shorts « prix qui chute » font
    // les meilleures vues : on en sort dès qu'une baisse réelle existe.
    if (process.env.ANGLE === "alerte") return null;
    if (THEME_DAY && !process.env.ANGLE) return null; // jour « thème » : pas de simple baisse
    const drops = [];
    for (const [k, series] of Object.entries(hist.routes || {})) {
      if (!k.startsWith(`${ORIGIN}-`)) continue;
      const pts = Object.entries(series).sort(([a], [b]) => a.localeCompare(b));
      if (pts.length < 3 || pts.at(-1)[0] !== today) continue;
      const r = routes.get(k);
      if (!r || !r.roundTrip || r.priceFrom == null || !r.departDate || !r.returnDate) continue;
      if (seen(bl?.[r.dest]?.cityFr || r.destCity)) continue;
      const prev = pts.slice(0, -1).map(([, v]) => v);
      const avg = prev.reduce((a, b) => a + b, 0) / prev.length;
      const now = pts.at(-1)[1];
      if (avg - now < 4 || (avg - now) / avg < 0.10 || Math.abs(now - r.priceFrom) > 1) continue;
      if (r.priceFrom > MAX_LEAD) continue;
      drops.push({ live: {
        city: bl?.[r.dest]?.cityFr || r.destCity, country: bl?.[r.dest]?.countryFr || r.country, iata: r.dest,
        priceOut: null, priceIn: null, total: Math.round(r.priceFrom * 100) / 100,
        depart: r.departDate, retour: r.returnDate,
      }, avg, pct: (avg - now) / avg, kind: "baisse" });
    }
    drops.sort((a, b) => boost(b) - boost(a));
    return drops[0] || null;
  } catch { return null; }
}

let top, angle = null;
const alert = SHORT ? await alertAngle() : null;
if (alert) {
  const { live, avg, pct, kind } = alert;
  angle = kind === "baisse"
    ? { key: "baisse", line1: "📉 PRIX EN BAISSE", line2: `−${Math.round(pct * 100)} % SUR CE VOL`, accent: "#fb923c",
        prompt: `Angle : PRIX EN BAISSE. ${live.city} (${live.country}) est descendu à ${Math.round(live.total)} euros aller-retour, contre environ ${Math.round(avg)} euros en moyenne ces derniers jours (moins ${Math.round(pct * 100)} pour cent). Hook = la baisse de prix SANS nommer la ville (suspense : la ville est révélée juste après, ex « Ce vol depuis ${A.city} vient de baisser de 17 pour cent ! »). Les 2 autres destinations sont des bonus. Titre : commence par 📉 et cite ${live.city} et le prix.` }
    : { key: "alerte", line1: "🚨 ALERTE PRIX", line2: `−${Math.round(pct * 100)} % : ÇA CHUTE`, accent: "#f87171",
    prompt: `Angle : ALERTE BAISSE DE PRIX. ${live.city} (${live.country}) vient de chuter à ${Math.round(live.total)} euros aller-retour au lieu d'environ ${Math.round(avg)} euros ces derniers jours (moins ${Math.round(pct * 100)} pour cent). Hook = l'urgence SANS nommer la ville (suspense : elle est révélée juste après, ex « Alerte : ce vol depuis ${A.city} vient de chuter ! »). Les 2 autres destinations sont des bonus en fin de liste. Titre : commence par 🚨 et cite ${live.city} et le prix.` };
  // l'alerte en tête (pas de re-tri), puis les 2 moins chères autres destinations
  top = [live, ...pool.filter((d) => d.iata !== live.iata).slice(0, COUNT - 1)];
} else if (SHORT) {
  // Angle du jour (forçable via ANGLE=soleil…), avec repli si pas assez d'offres pour ce thème.
  const forced = ANGLES.find((a) => a.key === process.env.ANGLE);
  const rot = ANGLES.map((_, k) => ANGLES[(dayIdx + k) % ANGLES.length]);
  // jours thème : soleil d'abord sur 2 jours sur 3 (meilleure rétention), sinon rotation
  const order = forced ? [forced] : (Math.floor(dayIdx / 2) % 3 !== 2 ? [ANGLES[1], ...rot] : rot);
  // Thème du jour ; s'il n'a pas assez d'offres → « top » (jamais le thème du lendemain, sinon doublon).
  angle = [order[0], ANGLES[0]].find((a) => pool.filter(a.filter).length >= COUNT) || ANGLES[0];
  const themed = pool.filter(angle.filter);
  // Le moins cher du thème en tête (hook prix), les autres tournent jour après jour.
  const fresh = themed.filter((d) => !seen(d.city));
  const POOL = (fresh.length >= COUNT ? fresh : themed).slice(0, Math.min(12, themed.length));
  const picked = POOL.length ? [POOL[0]] : [];
  const rest = POOL.slice(1);
  const start = rest.length ? (dayIdx * (COUNT - 1)) % rest.length : 0;
  for (let k = 0; k < COUNT - 1 && picked.length < POOL.length; k++) picked.push(rest[(start + k) % rest.length]);
  top = picked.filter((d, i, a) => a.findIndex((x) => x.iata === d.iata) === i).sort((a, b) => a.total - b.total);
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
  angle: angle && { key: angle.key, line1: angle.line1, line2: angle.line2, accent: angle.accent, prompt: angle.prompt },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(`OK ${top.length} destinations${angle ? ` [angle ${angle.key}]` : ""} (pool ${pool.length}), dès ${top[0]?.total}€ A/R (${top[0]?.city})`);
