// Génère le script voix-off à partir de data/fares.json.
// Utilise Claude si ANTHROPIC_API_KEY est présent, sinon un template.
// Écrit data/script.json : { intro, items:[{city,line}], outro, title, description }
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dir, "..", "data", "fares.json");
const OUT = join(__dir, "..", "data", "script.json");

const fares = JSON.parse(readFileSync(DATA, "utf8"));
const d = (s) => new Intl.DateTimeFormat("fr-BE", { day: "numeric", month: "long" }).format(new Date(s));

const PROMPT = `Tu es le scénariste d'une chaîne YouTube francophone (public belge) sur les bons plans vols.
Voici les offres réelles de la semaine (départ ${fares.originName}) :
${fares.deals.map((x, i) => `${i + 1}. ${x.city} (${x.country}) — ${Math.round(x.total)} euros aller-retour, ${x.depart} → ${x.retour}`).join("\n")}

Rends un JSON STRICT, sans texte autour, avec :
- "intro": 1 phrase d'accroche punchy (max 18 mots), ton direct, pas de "bonjour".
- "items": un tableau, un objet {"city","line"} par destination DANS LE MÊME ORDRE, "line" = 1 à 2 phrases vivantes mentionnant le prix et les dates, varie les formulations, ajoute un micro-argument concret par ville.
- "outro": 2 phrases courtes : (a) rappelle que le lien du vol ET de l'hôtel est en description ; (b) appelle à s'abonner car les prix bougent vite.
- "title": titre YouTube accrocheur < 80 caractères, un emoji, le meilleur prix, et OBLIGATOIREMENT le mot "Charleroi" (ex: "Vols depuis Charleroi dès 35€ ✈️"). C'est essentiel pour toucher le public belge.
- "description": description YouTube avec la liste numérotée, un disclaimer prix/bagages, et ces hashtags à la fin : #Charleroi #Belgique #BonsPlansBelgique #VolsPasChers #Voyage.
Français de Belgique, tutoiement, zéro blabla IA. Le départ est toujours Bruxelles-Charleroi (CRL).
IMPORTANT (texte lu à voix haute) : dans "intro", "items" et "outro", écris toujours "aller-retour" EN TOUTES LETTRES, jamais "A/R".
IMPORTANT (prix) : donne TOUJOURS les prix ARRONDIS à l'euro, SANS centimes ni décimales (ex: "35 euros", jamais "35,38"). N'invente pas de prix, utilise ceux donnés ci-dessus (déjà arrondis).`;

function validate(parsed) {
  if (!Array.isArray(parsed.items) || parsed.items.length !== fares.deals.length)
    throw new Error("items mal alignés");
  // réaligne les villes sur la data réelle (anti-hallucination)
  parsed.items = parsed.items.map((it, i) => ({ city: fares.deals[i].city, line: it.line }));
  // "A/R" → "aller-retour" ET prix sans décimales (ex "35,38 euros" → "35 euros")
  const clean = (t) => (t || "")
    .replace(/\bA\s*\/\s*R\b/gi, "aller-retour")
    .replace(/(\d+)[.,]\d{1,2}(\s*(?:€|euros?))/gi, "$1$2");
  parsed.intro = clean(parsed.intro);
  parsed.outro = clean(parsed.outro);
  parsed.items = parsed.items.map((it) => ({ city: it.city, line: clean(it.line) }));
  // garde-fou ciblage : "Charleroi" DOIT être dans le titre
  if (parsed.title && !/charleroi/i.test(parsed.title)) {
    parsed.title = `${parsed.title} — depuis Charleroi`.slice(0, 95);
  }
  return parsed;
}

function template() {
  const items = fares.deals.map((x) => ({
    city: x.city,
    line: `${x.city}, en ${x.country}, pour ${Math.round(x.total)} euros aller-retour. Départ le ${d(x.depart)}, retour le ${d(x.retour)}.`,
  }));
  const best = fares.deals[0];
  return {
    title: `✈️ ${fares.deals.length} vols pas chers depuis Charleroi — dès ${Math.round(best.total)}€ A/R`,
    description:
      `Les meilleures offres de vols aller-retour au départ de Bruxelles-Charleroi cette semaine.\n\n` +
      fares.deals.map((x, i) => `${i + 1}. ${x.city} (${x.country}) — ${Math.round(x.total)}€ | ${d(x.depart)} → ${d(x.retour)}`).join("\n") +
      `\n\nPrix relevés le ${d(fares.generatedAt)} via Ryanair, hors bagages. Vérifiez avant de réserver.\n#voyage #volspaschers #charleroi`,
    intro: `Voici les ${fares.deals.length} meilleurs vols pas chers au départ de Charleroi cette semaine. Le top à la fin.`,
    items,
    outro: `Prix relevés aujourd'hui, ils bougent vite. Abonne-toi pour le classement de la semaine prochaine.`,
  };
}

function extractJson(txt) {
  const clean = txt.trim().replace(/^```json\s*/i, "").replace(/^```\s*/, "").replace(/```$/, "");
  return JSON.parse(clean);
}

async function withGemini() {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.9 },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return validate(extractJson(j.candidates[0].content.parts[0].text));
}

async function withClaude() {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-opus-4-8",
      max_tokens: 2000,
      messages: [{ role: "user", content: PROMPT }],
    }),
  });
  if (!res.ok) throw new Error(`Claude HTTP ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return validate(extractJson(j.content[0].text));
}

let out;
if (process.env.GEMINI_API_KEY) {
  try { out = await withGemini(); console.log("Script via Gemini ✓"); }
  catch (e) { console.warn("Gemini KO:", e.message); }
}
if (!out && process.env.ANTHROPIC_API_KEY) {
  try { out = await withClaude(); console.log("Script via Claude ✓"); }
  catch (e) { console.warn("Claude KO:", e.message); }
}
if (!out) { console.log("Fallback → template"); out = template(); }

writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log("Titre:", out.title);
