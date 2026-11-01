// Génère des sous-titres animés (chunks de 2-3 mots) synchronisés sur la voix.
// Pas de timestamps mot-à-mot dispo → répartition proportionnelle à la longueur des mots
// sur la durée réelle de chaque segment (timing.json). Écrit data/captions.json.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, "..");
const script = JSON.parse(readFileSync(join(ROOT, "data", "script.json"), "utf8"));
const timing = JSON.parse(readFileSync(join(ROOT, "data", "timing.json"), "utf8"));

const textOf = {
  intro: script.intro,
  outro: script.outro,
  ...Object.fromEntries(script.items.map((it, i) => [`item${i}`, it.line])),
};

const CHUNK = 3; // mots par sous-titre
function chunks(text) {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const out = [];
  for (let i = 0; i < words.length; i += CHUNK) out.push(words.slice(i, i + CHUNK));
  return out;
}

const captions = [];
for (const seg of timing.segments) {
  const text = textOf[seg.id];
  if (!text) continue;
  const groups = chunks(text);
  // poids = nb de caractères du chunk → durées proportionnelles
  const weights = groups.map((g) => g.join(" ").length);
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  let t = seg.start;
  groups.forEach((g, i) => {
    const d = (seg.duration * weights[i]) / totalW;
    captions.push({ start: t, end: t + d, text: g.join(" ") });
    t += d;
  });
}

writeFileSync(join(ROOT, "data", "captions.json"), JSON.stringify({ cues: captions }, null, 2));
console.log(`OK ${captions.length} sous-titres`);
