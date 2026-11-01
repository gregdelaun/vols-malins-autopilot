// Collecte les meilleures offres de vols aller-retour au départ de Charleroi (CRL)
// via l'API publique Ryanair. Écrit data/fares.json
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dir, "..", "data", "fares.json");

const ORIGIN = "CRL";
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
    market: "fr-be",
    language: "fr",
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

const top = Object.values(deals).sort((a, b) => a.total - b.total).slice(0, 8);

const payload = {
  origin: ORIGIN,
  originName: "Bruxelles-Charleroi",
  generatedAt: new Date().toISOString(),
  weekLabel: new Intl.DateTimeFormat("fr-BE", { day: "numeric", month: "long" }).format(TODAY),
  deals: top,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(`OK ${top.length} destinations, dès ${top[0]?.total}€ A/R (${top[0]?.city})`);
