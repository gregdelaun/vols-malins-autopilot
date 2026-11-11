// Génère la voix-off par segment (intro + 1 par ville + outro).
// Priorité : ElevenLabs > Gemini TTS (gratuit) > `say` (macOS).
// Écrit public/audio/*.wav et data/timing.json avec la durée de chaque segment.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, "..");
const AUDIO = join(ROOT, "public", "audio");
mkdirSync(AUDIO, { recursive: true });

const script = JSON.parse(readFileSync(join(ROOT, "data", "script.json"), "utf8"));
const segments = [
  { id: "intro", text: script.intro },
  ...script.items.map((it, i) => ({ id: `item${i}`, text: it.line })),
  { id: "outro", text: script.outro },
];

const FR_VOICE = "Thomas"; // voix macOS fr_FR
const EL_VOICE = process.env.ELEVENLABS_VOICE_ID || "";
const TEMPO = process.env.TTS_TEMPO || "1.1"; // 1.1 = +10 % de débit
const GEMINI_VOICE = process.env.GEMINI_TTS_VOICE || "Kore"; // ton enthousiaste
const STYLE = "Lis comme un youtubeur voyage, ton dynamique, enthousiaste et naturel, débit vif : ";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function durationSec(wav) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1", wav,
  ]).toString().trim();
  return parseFloat(out);
}

async function elevenlabs(text, wav) {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICE}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
    }
  );
  if (!res.ok) throw new Error(`EL HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const mp3 = wav.replace(/\.wav$/, ".mp3");
  writeFileSync(mp3, buf);
  execFileSync("ffmpeg", ["-y", "-i", mp3, "-ar", "44100", "-ac", "2", wav], { stdio: "ignore" });
}

// Gemini TTS : renvoie du PCM L16 24 kHz mono (base64) → WAV via ffmpeg.
// Gère le 429 (free tier) avec backoff.
async function gemini(text, wav, tries = 6) {
  const model = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  for (let a = 0; a < tries; a++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: STYLE + text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICE } } },
          },
        }),
      }
    );
    if (res.status === 429 || res.status >= 500) { const w = 8000 * (a + 1); console.log(`  HTTP ${res.status}, pause ${w / 1000}s…`); await sleep(w); continue; }
    if (!res.ok) throw new Error(`Gemini TTS HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    // Le TTS renvoie parfois un candidat SANS audio (finishReason OTHER, bug intermittent) → on réessaie.
    const d = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData.data;
    if (!d) { const w = 5000 * (a + 1); console.log(`  réponse sans audio (${j.candidates?.[0]?.finishReason || "?"}), nouvel essai dans ${w / 1000}s…`); await sleep(w); continue; }
    const pcm = wav.replace(/\.wav$/, ".pcm");
    writeFileSync(pcm, Buffer.from(d, "base64"));
    // Rétention : on coupe les silences de début/fin du TTS et on accélère légèrement (TTS_TEMPO).
    const trim = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05";
    const af = `${trim},areverse,${trim},areverse,atempo=${TEMPO}`;
    execFileSync("ffmpeg", ["-y", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", pcm,
      "-af", af, "-ar", "44100", "-ac", "2", wav], { stdio: "ignore" });
    return;
  }
  throw new Error("Gemini TTS: échec après plusieurs essais");
}

function sayVoice(text, wav) {
  const aiff = wav.replace(/\.wav$/, ".aiff");
  execFileSync("say", ["-v", FR_VOICE, "-o", aiff, text]);
  execFileSync("ffmpeg", ["-y", "-i", aiff, "-ar", "44100", "-ac", "2", wav], { stdio: "ignore" });
}

const useEL = !!(process.env.ELEVENLABS_API_KEY && EL_VOICE);
const useGemini = !useEL && !!process.env.GEMINI_API_KEY;
const engine = useEL ? "ElevenLabs" : useGemini ? `Gemini TTS (${GEMINI_VOICE})` : `macOS say (${FR_VOICE})`;
console.log("Voix:", engine);

const timing = [];
let cursor = 0;
const GAP = 0.18; // respiration entre segments (court = rétention)
for (const seg of segments) {
  const wav = join(AUDIO, `${seg.id}.wav`);
  if (useEL) await elevenlabs(seg.text, wav);
  else if (useGemini) { await gemini(seg.text, wav); await sleep(1500); }
  else sayVoice(seg.text, wav);
  const dur = durationSec(wav);
  timing.push({ id: seg.id, start: cursor, duration: dur });
  cursor += dur + GAP;
}

// Piste combinée avec un silence entre chaque segment → public/audio/narration.wav
const inputs = [];
timing.forEach((seg) => inputs.push("-i", join(AUDIO, `${seg.id}.wav`)));
const n = timing.length;
let chain = "";
let labels = "";
let sil = 0;
for (let i = 0; i < n; i++) {
  labels += `[${i}:a]`;
  if (i < n - 1) {
    chain += `aevalsrc=0:d=${GAP}:s=44100:channel_layout=stereo[sil${sil}];`;
    labels += `[sil${sil}]`;
    sil++;
  }
}
const filtergraph = `${chain}${labels}concat=n=${n + sil}:v=0:a=1[out]`;
execFileSync("ffmpeg", [
  "-y", ...inputs,
  "-filter_complex", filtergraph,
  "-map", "[out]", "-ar", "44100", "-ac", "2",
  join(AUDIO, "narration.wav"),
], { stdio: "ignore" });

writeFileSync(join(ROOT, "data", "timing.json"), JSON.stringify({ total: cursor, segments: timing }, null, 2));
console.log(`OK ${segments.length} segments, narration.wav, durée ~${cursor.toFixed(1)}s`);
