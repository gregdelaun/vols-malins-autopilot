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

const SHORT = process.env.SHORT === "1";
// Multi-aéroport : Charleroi (public belge) ou Paris-Beauvais (public français, 86 % de nos vues).
const CITY = fares.originCity || "Charleroi";
const BE = (fares.market || "fr-be") === "fr-be";
const PUBLIC = BE ? "public belge" : "public français";
const LANGUE = BE ? "Français de Belgique" : "Français de France";
const TAGS = BE ? "#Charleroi #Belgique #BonsPlansBelgique #VolsPasChers" : "#Paris #Beauvais #BonsPlansVoyage #VolsPasChers";
const CITY_RE = new RegExp(CITY, "i");

const DEALS_TXT = fares.deals
  .map((x, i) => `${i + 1}. ${x.city} (${x.country}) — ${Math.round(x.total)} euros aller-retour, ${x.depart} → ${x.retour}`)
  .join("\n");

const PROMPT_LONG = `Tu es le scénariste d'une chaîne YouTube francophone (${PUBLIC}) sur les bons plans vols.
Voici les offres réelles de la semaine (départ ${fares.originName}) :
${DEALS_TXT}

Rends un JSON STRICT, sans texte autour, avec :
- "intro": 1 phrase d'accroche punchy (max 18 mots), ton direct, pas de "bonjour".
- "items": un tableau, un objet {"city","line"} par destination DANS LE MÊME ORDRE, "line" = 1 à 2 phrases vivantes mentionnant le prix et les dates, varie les formulations, ajoute un micro-argument concret par ville.
- "outro": 2 phrases courtes : (a) rappelle que le lien du vol ET de l'hôtel est en description ; (b) appelle à s'abonner car les prix bougent vite.
- "title": titre YouTube accrocheur < 80 caractères pensé pour la RECHERCHE YouTube/Google : OBLIGATOIREMENT "vols pas chers" et "${CITY}", le nombre de destinations, le meilleur prix et la période (ex: "Vols pas chers depuis ${CITY} : top ${fares.deals.length} de la semaine dès 30€ ✈️ (${fares.weekLabel})").
- "description": description YouTube avec la liste numérotée, un disclaimer prix/bagages, et ces hashtags à la fin : ${TAGS} #Voyage.
${LANGUE}, tutoiement, zéro blabla IA. Le départ est toujours ${fares.originName} (${fares.origin}).
IMPORTANT (texte lu à voix haute) : dans "intro", "items" et "outro", écris toujours "aller-retour" EN TOUTES LETTRES, jamais "A/R".
IMPORTANT (prix) : donne TOUJOURS les prix ARRONDIS à l'euro, SANS centimes ni décimales (ex: "35 euros", jamais "35,38"). N'invente pas de prix, utilise ceux donnés ci-dessus (déjà arrondis).`;

const ANGLE_TXT = fares.angle?.prompt ? `ANGLE DU JOUR (respecte-le dans le hook, les phrases et le titre) — ${fares.angle.prompt}` : "";

const PROMPT_SHORT = `Tu es le scénariste d'un YouTube SHORT francophone (${PUBLIC}) sur les bons plans vols. Format vertical ULTRA-court (~15 secondes au total), rythme très rapide, zéro temps mort : nos stats montrent que les gens décrochent après 10 secondes, chaque mot compte.
Voici les ${fares.deals.length} offres réelles du jour (départ ${fares.originName}) :
${DEALS_TXT}

${ANGLE_TXT}

Rends un JSON STRICT, sans texte autour, avec :
- "intro": un HOOK de max 9 mots, qui ne cite AUCUN nom de ville (la 1re ville est révélée juste après sur sa propre carte : la nommer dans le hook ferait doublon) qui scotche dans les 3 premières secondes, dans l'esprit de l'ANGLE ci-dessus, et qui cite le prix le plus bas.
- "items": un tableau, un objet {"city","line"} par destination DANS LE MÊME ORDRE, "line" = UNE phrase ultra-courte (max 7 mots) avec la ville + le prix, ton punchy (ex: "Bologne, 35 euros aller-retour !"). Pas de dates (trop long à l'oral).
- "outro": max 7 mots : une QUESTION + le lien (ex: "Tu prends lequel ? Lien sur la chaîne !"). Ne dis JAMAIS "en description" (les liens n'y sont pas cliquables sur les Shorts).
- "title": titre YouTube Short < 70 caractères, un emoji, contenant le mot "${CITY}", OBLIGATOIREMENT le nom de la 1re destination (${fares.deals[0].city}) et son prix (${Math.round(fares.deals[0].total)}€) — nos Shorts avec « ville + prix » dans le titre font le plus de vues —, se terminant par " #Shorts". Le titre doit coller à l'ANGLE du jour et être formulé de façon originale : INTERDIT de commencer par "Vols ${CITY} dès" (formule déjà trop utilisée sur la chaîne). Varie la structure : question, défi, comparaison, curiosité. Ex selon l'angle : "Marre de la pluie ? Soleil à 33€ depuis ${CITY} ☀️ #Shorts", "Un week-end moins cher qu'un resto (${CITY}) 🍝 #Shorts", "3 villes que personne ne connaît, dès ${CITY} 🤫 #Shorts".
- "description": courte (3-4 lignes), la liste numérotée des ${fares.deals.length} villes+prix, un mini-disclaimer prix, et ces hashtags à la fin : #Shorts ${TAGS}.
${LANGUE}, tutoiement, zéro blabla IA. Le départ est toujours ${fares.originName} (${fares.origin}).
IMPORTANT (texte lu à voix haute) : écris toujours "aller-retour" EN TOUTES LETTRES, jamais "A/R". Reste BREF : chaque phrase doit se dire en quelques secondes.
IMPORTANT (prix) : prix ARRONDIS à l'euro, SANS décimales (ex: "36 euros", jamais "36,20"). N'invente pas de prix, utilise ceux ci-dessus.`;

const PROMPT = SHORT ? PROMPT_SHORT : PROMPT_LONG;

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
  if (parsed.title && !CITY_RE.test(parsed.title)) {
    parsed.title = `${parsed.title} — depuis ${CITY}`.slice(0, 95);
  }
  // alerte/baisse : hook fixe (sinon Gemini cite parfois le prix d'une AUTRE ville que le gros prix affiché)
  if (SHORT && ["alerte", "baisse"].includes(fares.angle?.key)) parsed.intro = template().intro;
  // outro = appel à l'abonnement (1 Short viral à 1 100 vues = 0 abonné avec l'ancienne outro)
  if (SHORT) parsed.outro = template().outro;
  // anti-doublon : le hook ne doit pas nommer la 1re ville (elle a sa carte juste après)
  if (SHORT && parsed.intro && parsed.intro.toLowerCase().includes(fares.deals[0].city.toLowerCase())) parsed.intro = template().intro;
  // ville + prix du 1er deal dans le titre (meilleur CTR constaté) — sinon titre template
  if (SHORT && parsed.title && !(parsed.title.toLowerCase().includes(fares.deals[0].city.toLowerCase()) && parsed.title.includes(String(Math.round(fares.deals[0].total))))) parsed.title = template().title;
  // anti-répétition : la formule "Vols Charleroi dès…" est bannie en mode Short
  if (SHORT && parsed.title && new RegExp(`^\\s*vols?\\s+(depuis\\s+)?${CITY}\\s+dès`, "i").test(parsed.title)) parsed.title = template().title;
  // garde-fou Short : "#Shorts" dans le titre (classification YouTube)
  if (SHORT && parsed.title && !/#shorts/i.test(parsed.title)) {
    parsed.title = `${parsed.title.slice(0, 85).trim()} #Shorts`;
  }
  return parsed;
}

function template() {
  const items = fares.deals.map((x) => ({
    city: x.city,
    line: `${x.city}, en ${x.country}, pour ${Math.round(x.total)} euros aller-retour. Départ le ${d(x.depart)}, retour le ${d(x.retour)}.`,
  }));
  const best = fares.deals[0];
  if (SHORT) {
    const P = (x) => Math.round(x.total);
    return {
      items: fares.deals.map((x) => ({ city: x.city, line: `${x.city} : ${P(x)} euros aller-retour !` })),
      intro: fares.angle?.key === "alerte"
        ? `Alerte ! Ce vol depuis ${CITY} vient de chuter !`
        : fares.angle?.key === "baisse"
        ? `Ce vol depuis ${CITY} vient de baisser !`
        : `${P(best)} euros l'aller-retour depuis ${CITY}, sérieux ?!`,
      title: ({
        soleil: `☀️ ${best.city} à ${Math.round(best.total)}€ depuis ${CITY} : bye bye la pluie #Shorts`,
        weekend: `${best.city} à ${Math.round(best.total)}€ depuis ${CITY} : le week-end moins cher qu'un resto 🍝 #Shorts`,
        pepites: `${best.city} à ${Math.round(best.total)}€ depuis ${CITY} : la pépite que personne ne connaît 🤫 #Shorts`,
        baisse: `📉 ${best.city} à ${Math.round(best.total)}€ depuis ${CITY} : le prix baisse #Shorts`,
        alerte: `🚨 ${best.city} à ${Math.round(best.total)}€ depuis ${CITY} : ça ne durera pas #Shorts`,
      })[fares.angle?.key] || `${best.city} à ${Math.round(best.total)}€ l'aller-retour depuis ${CITY} ?! ✈️ #Shorts`,
      description:
        `${fares.deals.length} vols aller-retour pas chers depuis ${fares.originName}, prix du jour.\n\n` +
        fares.deals.map((x, i) => `${i + 1}. ${x.city} — ${Math.round(x.total)}€`).join("\n") +
        `\n\nPrix Ryanair hors bagages, susceptibles de changer.\n#Shorts ${TAGS}`,
      // Duel A ou B = question facile → commentaires (0 commentaire sur 30 vidéos avec l'ancienne outro)
      outro: fares.deals.length >= 2
        ? `${fares.deals[0].city} ou ${fares.deals[1].city} ? Dis-le en commentaire !`
        : `Abonne-toi pour l'alerte de demain !`,
    };
  }
  return {
    title: `✈️ ${fares.deals.length} vols pas chers depuis ${CITY} — dès ${Math.round(best.total)}€ A/R`,
    description:
      `Les meilleures offres de vols aller-retour au départ de ${fares.originName} cette semaine.\n\n` +
      fares.deals.map((x, i) => `${i + 1}. ${x.city} (${x.country}) — ${Math.round(x.total)}€ | ${d(x.depart)} → ${d(x.retour)}`).join("\n") +
      `\n\nPrix relevés le ${d(fares.generatedAt)} via Ryanair, hors bagages. Vérifiez avant de réserver.\n${TAGS}`,
    intro: `Voici les ${fares.deals.length} meilleurs vols pas chers au départ de ${CITY} cette semaine. Le top à la fin.`,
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
  // JSON parfois mal formé / réponse vide → jusqu'à 3 essais avant le template
  for (let a = 1; a <= 3 && !out; a++) {
    try { out = await withGemini(); console.log(`Script via Gemini ✓${a > 1 ? ` (essai ${a})` : ""}`); }
    catch (e) { console.warn(`Gemini KO (essai ${a}/3):`, e.message); }
  }
}
if (!out && process.env.ANTHROPIC_API_KEY) {
  try { out = await withClaude(); console.log("Script via Claude ✓"); }
  catch (e) { console.warn("Claude KO:", e.message); }
}
if (!out) { console.log("Fallback → template"); out = template(); }

writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log("Titre:", out.title);
