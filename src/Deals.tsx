import React from "react";
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, spring,
  useCurrentFrame, useVideoConfig, staticFile, Easing,
} from "remotion";

const FLAG: Record<string, string> = {
  Italie: "🇮🇹", Suède: "🇸🇪", Hongrie: "🇭🇺", Espagne: "🇪🇸",
  France: "🇫🇷", Portugal: "🇵🇹", Allemagne: "🇩🇪", Grèce: "🇬🇷",
  "Royaume-Uni": "🇬🇧", Pologne: "🇵🇱", Maroc: "🇲🇦", Croatie: "🇭🇷",
  Roumanie: "🇷🇴", Albanie: "🇦🇱", Irlande: "🇮🇪", Slovaquie: "🇸🇰", Lituanie: "🇱🇹", Lettonie: "🇱🇻",
  Finlande: "🇫🇮", "Tchéquie": "🇨🇿", "République tchèque": "🇨🇿", Bulgarie: "🇧🇬", Malte: "🇲🇹",
  Autriche: "🇦🇹", "Monténégro": "🇲🇪", "Bosnie-Herzégovine": "🇧🇦", Chypre: "🇨🇾", Jordanie: "🇯🇴",
  Danemark: "🇩🇰", Norvège: "🇳🇴", Turquie: "🇹🇷", Belgique: "🇧🇪", "Pays-Bas": "🇳🇱",
};
const fdate = (s: string) =>
  new Intl.DateTimeFormat("fr-BE", { day: "numeric", month: "short" }).format(new Date(s));
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

type Deal = { city: string; country: string; total: number; depart: string; retour: string; iata: string };
type Seg = { id: string; start: number; duration: number };
type Cue = { start: number; end: number; text: string };
type Props = {
  fares: { deals: Deal[]; originName: string; weekLabel: string };
  script: { title: string; intro: string; items: { city: string; line: string }[]; outro: string };
  timing: { total: number; segments: Seg[] };
  photos: { hasPhotos: boolean; map?: Record<string, string[]> };
  captions: { cues: Cue[] };
  audio: string;
};

// Photo plein écran + Ken Burns. `imgs` = 1 ou 2 photos coupées au milieu du plan.
const Backdrop: React.FC<{ imgs: string[]; seed: number; durFrames: number }> = ({ imgs, seed, durFrames }) => {
  const f = useCurrentFrame();
  if (!imgs.length) {
    const hue = (seed * 47) % 360;
    return <AbsoluteFill style={{
      background: `radial-gradient(1400px 1400px at 30% 20%, hsl(${hue},70%,22%), transparent 60%),
                   radial-gradient(1200px 1200px at 80% 85%, hsl(${(hue + 140) % 360},65%,20%), #0b1020 65%)`,
    }} />;
  }
  // 1 SEULE photo par plan (Shorts ~12 s : couper au milieu = une image/seconde, fatigant),
  // Ken Burns lent et discret, léger fondu d'entrée.
  const idx = 0;
  const p = Math.min(1, f / Math.max(1, durFrames));
  const scale = interpolate(p, [0, 1], [1.06, 1.13]);
  const dir = seed % 2 === 0 ? 1 : -1;
  const x = interpolate(p, [0, 1], [0, 18 * dir]);
  const y = interpolate(p, [0, 1], [8, -8]);
  const fade = interpolate(f, [0, 6], [seed === 0 ? 1 : 0.35, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Img src={imgs[idx]} style={{
        width: "100%", height: "100%", objectFit: "cover", opacity: fade,
        transform: `scale(${scale}) translate(${x}px, ${y}px)`,
      }} />
    </AbsoluteFill>
  );
};

const Scrim: React.FC = () => (
  <AbsoluteFill style={{
    background: "linear-gradient(to bottom, rgba(8,11,25,0.5) 0%, rgba(8,11,25,0.1) 28%, rgba(8,11,25,0.3) 52%, rgba(8,11,25,0.94) 86%)",
  }} />
);

// HOOK 3s : plus belle image + prix choc instantané + accroche courte
type Angle = { key?: string; line1?: string; line2?: string; accent?: string };
const Hook: React.FC<{ deals: Deal[]; week: string; city: string; angle?: Angle }> = ({ deals, week, city, angle }) => {
  const accent = angle?.accent || "#4ade80";
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const best = Math.round(deals[0].total);
  const pop = spring({ frame: f, fps, config: { damping: 9, stiffness: 180 } });
  const slam = spring({ frame: f - 6, fps, config: { damping: 11, stiffness: 150 } });
  const n = deals.length;
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 70 }}>
      <div style={{
        fontSize: 54, fontWeight: 800, color: "white", fontFamily: SANS, textAlign: "center",
        letterSpacing: 1, opacity: slam, transform: `translateY(${(1 - slam) * -30}px)`,
        textShadow: "0 6px 30px rgba(0,0,0,0.8)",
      }}>{angle?.line1 || `${n} VOLS PAS CHERS`}</div>
      <div style={{
        fontSize: 60, fontWeight: 800, color: "white", fontFamily: SANS, marginTop: 6,
        opacity: slam, textShadow: "0 6px 30px rgba(0,0,0,0.8)",
      }}>{angle?.line2 || `DEPUIS ${city.toUpperCase()}`}</div>
      <div style={{
        marginTop: 30, fontSize: 90, fontWeight: 900, color: "white", fontFamily: SANS,
        transform: `scale(${0.5 + pop * 0.5})`,
      }}>dès</div>
      <div style={{
        fontSize: 280, fontWeight: 900, color: accent, fontFamily: SANS, lineHeight: 0.9,
        transform: `scale(${0.4 + pop * 0.6})`, textShadow: `0 12px 50px ${accent}80`,
      }}>{best}€</div>
      <div style={{
        marginTop: 20, fontSize: 46, fontWeight: 800, color: "white", fontFamily: SANS,
        background: "#ef4444", padding: "14px 40px", borderRadius: 50,
        opacity: interpolate(f, [18, 32], [0, 1], { extrapolateRight: "clamp" }),
      }}>aller-retour 👇</div>
    </AbsoluteFill>
  );
};

const CountPrice: React.FC<{ total: number }> = ({ total }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const t = interpolate(f, [3, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const pop = spring({ frame: f - 3, fps, config: { damping: 9, stiffness: 170 } });
  return (
    <span style={{
      display: "inline-block", transform: `scale(${0.6 + pop * 0.4})`,
      fontSize: 190, fontWeight: 900, color: "#4ade80", fontFamily: SANS,
      lineHeight: 1, textShadow: "0 8px 30px rgba(74,222,128,0.35)",
    }}>{Math.round(total * t)}€</span>
  );
};

const Card: React.FC<{ deal: Deal; rank: number }> = ({ deal, rank }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 18, stiffness: 110 } });
  const cityIn = spring({ frame: f - 2, fps, config: { damping: 16 } });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", padding: 80, paddingBottom: 150 }}>
      <div style={{
        position: "absolute", top: 110, left: 80, fontSize: 52, fontWeight: 900,
        color: "white", fontFamily: SANS, background: "rgba(239,68,68,0.95)",
        width: 110, height: 110, borderRadius: 28, display: "flex",
        alignItems: "center", justifyContent: "center", transform: `scale(${s})`,
        boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
      }}>#{rank}</div>

      <div style={{ opacity: cityIn, transform: `translateX(${(1 - cityIn) * -60}px)` }}>
        <div style={{ fontSize: 66 }}>{FLAG[deal.country] ?? "🌍"}</div>
        <div style={{
          fontSize: 132, fontWeight: 900, color: "white", fontFamily: SANS,
          letterSpacing: -4, lineHeight: 0.95, textShadow: "0 8px 40px rgba(0,0,0,0.7)",
        }}>{deal.city}</div>
        <div style={{ fontSize: 46, color: "#cbd5e1", fontWeight: 700, fontFamily: SANS, marginTop: 4 }}>
          {deal.country}
        </div>
      </div>

      <div style={{ marginTop: 20, display: "flex", alignItems: "baseline", gap: 18 }}>
        <CountPrice total={deal.total} />
        <span style={{ fontSize: 42, color: "#e2e8f0", fontWeight: 700, fontFamily: SANS }}>A/R</span>
      </div>

      <div style={{
        marginTop: 18, fontSize: 46, color: "white", fontWeight: 800, fontFamily: SANS,
        display: "inline-block", background: "rgba(59,130,246,0.9)", borderRadius: 20,
        padding: "14px 30px", alignSelf: "flex-start",
        opacity: interpolate(f, [8, 20], [0, 1], { extrapolateRight: "clamp" }),
      }}>🗓️ {fdate(deal.depart)} → {fdate(deal.retour)}</div>
    </AbsoluteFill>
  );
};

const Outro: React.FC<{ text: string }> = ({ text }) => {
  const f = useCurrentFrame(); const { fps, width, height } = useVideoConfig();
  const wide = width > height; // vidéo longue 16:9 : les liens de description y sont cliquables
  const s = spring({ frame: f, fps, config: { damping: 14 } });
  const pulse = 1 + 0.06 * Math.sin((f / fps) * 6);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 80 }}>
      <div style={{ fontSize: 130, transform: `scale(${s})` }}>{/commentaire/i.test(text) ? "💬" : "🔔"}</div>
      <div style={{
        fontSize: 56, color: "white", textAlign: "center", marginTop: 28, fontFamily: SANS,
        lineHeight: 1.2, fontWeight: 800, opacity: s, maxWidth: 900, textShadow: "0 6px 30px rgba(0,0,0,0.7)",
      }}>{text}</div>
      {/* Les liens ne sont PAS cliquables dans la description d'un Short → on renvoie vers la chaîne */}
      <div style={{
        marginTop: 46, transform: `scale(${pulse})`, background: "#ef4444",
        color: "white", fontSize: 54, fontWeight: 900, fontFamily: SANS,
        padding: "28px 60px", borderRadius: 60, boxShadow: "0 16px 50px rgba(239,68,68,0.5)",
      }}>{wide ? "🔗 LIENS EN DESCRIPTION" : "🔔 ABONNE-TOI"}</div>
      <div style={{
        marginTop: 26, fontSize: 46, color: "#fde68a", fontFamily: SANS, fontWeight: 800,
        opacity: s, textShadow: "0 4px 20px rgba(0,0,0,0.8)",
      }}>{wide ? "volsmalins.be/go" : "🔗 lien sur la chaîne · volsmalins.be/go"}</div>
    </AbsoluteFill>
  );
};

// Sous-titres animés type karaoke, bas-centre
const Captions: React.FC<{ cues: Cue[] }> = ({ cues }) => {
  const f = useCurrentFrame(); const { fps, width, height } = useVideoConfig();
  const wide = width > height; // 16:9 : sous-titres à droite pour ne pas couvrir la carte (en bas à gauche)
  const t = f / fps;
  const cue = cues.find((c) => t >= c.start && t < c.end);
  if (!cue) return null;
  const local = (t - cue.start) * fps;
  const pop = spring({ frame: local, fps, config: { damping: 12, stiffness: 200 } });
  return (
    <AbsoluteFill style={wide
      ? { justifyContent: "flex-end", alignItems: "flex-end", paddingBottom: 90, paddingRight: 80 }
      : { justifyContent: "flex-end", alignItems: "center", paddingBottom: 60 }}>
      <div style={{
        fontSize: 62, fontWeight: 900, color: "white", fontFamily: SANS, textAlign: "center",
        textTransform: "uppercase", letterSpacing: 0.5, maxWidth: 940, lineHeight: 1.1,
        transform: `scale(${0.9 + pop * 0.1})`,
        textShadow: "0 4px 18px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.9)",
        WebkitTextStroke: "2px rgba(0,0,0,0.55)",
      }}>{cue.text}</div>
    </AbsoluteFill>
  );
};

const ProgressBar: React.FC<{ total: number }> = ({ total }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const p = Math.min(1, (f / fps) / total);
  return <div style={{ position: "absolute", top: 0, left: 0, height: 10, width: `${p * 100}%`, background: "#4ade80", zIndex: 20 }} />;
};

export const Deals: React.FC<Props> = ({ fares, script, timing, photos, captions, audio }) => {
  const { fps } = useVideoConfig();
  const seg = (id: string) => timing.segments.find((s) => s.id === id)!;
  const frames = (s: Seg, pad = 0.35) => Math.round((s.duration + pad) * fps);
  const at = (s: Seg) => Math.round(s.start * fps);
  const imgsOf = (iata: string): string[] =>
    (photos.hasPhotos && photos.map?.[iata] ? photos.map[iata] : []).map((p) => staticFile(p));

  const intro = seg("intro");
  const outro = seg("outro");
  const firstImgs = imgsOf(fares.deals[0].iata);
  // Hook = 2e photo de la 1re ville (si dispo) → la carte n°1 montre une autre vue, pas la même image 2×
  const introImgs = firstImgs.length > 1 ? [firstImgs[1]] : firstImgs;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0b1020" }}>
      <Audio src={audio} />
      <ProgressBar total={timing.total} />

      <Sequence from={at(intro)} durationInFrames={frames(intro)}>
        <Backdrop imgs={introImgs} seed={0} durFrames={frames(intro)} />
        <Scrim />
        <Hook deals={fares.deals} week={fares.weekLabel} city={(fares as any).originCity || "Charleroi"} angle={(fares as any).angle} />
      </Sequence>

      {fares.deals.map((deal, i) => {
        const s = seg(`item${i}`);
        return (
          <Sequence key={i} from={at(s)} durationInFrames={frames(s)}>
            <Backdrop imgs={imgsOf(deal.iata)} seed={i + 1} durFrames={frames(s)} />
            <Scrim />
            <Card deal={deal} rank={i + 1} />
          </Sequence>
        );
      })}

      <Sequence from={at(outro)} durationInFrames={frames(outro, 0.6)}>
        <Backdrop imgs={introImgs} seed={9} durFrames={frames(outro, 0.6)} />
        <AbsoluteFill style={{ background: "rgba(8,11,25,0.78)" }} />
        <Outro text={script.outro} />
      </Sequence>

      {/* sous-titres au-dessus de tout, sauf outro (CTA déjà clair) */}
      <Sequence from={0} durationInFrames={at(outro)}>
        <Captions cues={captions.cues} />
      </Sequence>
    </AbsoluteFill>
  );
};
