import React from "react";
import {
  AbsoluteFill, Img, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from "remotion";

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const MAP_W = 2048, MAP_H = 1024; // image équirectangulaire
const proj = (lat: number, lon: number) => ({
  x: ((lon + 180) / 360) * MAP_W,
  y: ((90 - lat) / 180) * MAP_H,
});

type Deal = { city: string; total: number; lat?: number; lon?: number; iata: string };
type Props = {
  fares: { deals: Deal[]; origin_lat?: number; origin_lon?: number };
};

// Carte qui part d'une vue large Europe puis PLONGE sur chaque destination,
// en laissant une épingle à chaque fois (vision globale qui se construit).
export const MapDive: React.FC<Props> = ({ fares }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const deals = fares.deals.filter((d) => d.lat != null && d.lon != null);

  const INTRO = 1.2; // vue large
  const PER = 1.7;   // par destination
  const t = frame / fps;

  // Keyframes (focus + zoom)
  const wide = { lat: 49, lon: 9, s: 3.0 };
  const kf = [{ at: 0, ...wide }];
  deals.forEach((d, i) => kf.push({ at: INTRO + i * PER, lat: d.lat!, lon: d.lon!, s: 9.5 }));

  // interpolation du focus entre keyframes
  let a = kf[0], b = kf[0];
  for (let i = 0; i < kf.length - 1; i++) {
    if (t >= kf[i].at && t < kf[i + 1].at) { a = kf[i]; b = kf[i + 1]; }
  }
  if (t >= kf[kf.length - 1].at) { a = b = kf[kf.length - 1]; }
  const span = Math.max(0.001, b.at - a.at);
  const p = Math.min(1, Math.max(0, (t - a.at) / span));
  const e = Easing.inOut(Easing.cubic)(p);
  const lat = a.lat + (b.lat - a.lat) * e;
  const lon = a.lon + (b.lon - a.lon) * e;
  const S = a.s + (b.s - a.s) * e;

  const f = proj(lat, lon);
  const tx = width / 2 - f.x * S;
  const ty = height / 2 - f.y * S;

  // combien de destinations déjà atteintes (épingle posée)
  const reached = deals.filter((_, i) => t >= INTRO + i * PER - 0.15).length;
  const origin = fares.origin_lat != null ? proj(fares.origin_lat, fares.origin_lon!) : null;
  const curIdx = Math.min(deals.length - 1, Math.max(0, Math.floor((t - INTRO) / PER)));
  const cur = deals[curIdx];

  return (
    <AbsoluteFill style={{ backgroundColor: "#06101f", overflow: "hidden" }}>
      {/* conteneur carte transformé */}
      <div style={{
        position: "absolute", width: MAP_W, height: MAP_H, top: 0, left: 0,
        transform: `translate(${tx}px, ${ty}px) scale(${S})`, transformOrigin: "0 0",
      }}>
        <Img src={staticFile("world.jpg")} style={{ width: MAP_W, height: MAP_H, filter: "saturate(1.15) brightness(1.05)" }} />

        {/* Charleroi (origine) */}
        {origin && (
          <div style={{
            position: "absolute", left: origin.x, top: origin.y,
            width: 10 / S, height: 10 / S, borderRadius: "50%", background: "#facc15",
            border: `${2 / S}px solid white`, transform: "translate(-50%,-50%)",
          }} />
        )}

        {/* épingles accumulées */}
        {deals.map((d, i) => {
          if (i >= reached) return null;
          const q = proj(d.lat!, d.lon!);
          const isNew = i === reached - 1;
          const localFrame = frame - (INTRO + i * PER) * fps;
          const drop = isNew ? spring({ frame: localFrame, fps, config: { damping: 11, stiffness: 160 } }) : 1;
          const r = (isNew ? 9 : 7) / S;
          return (
            <div key={i} style={{
              position: "absolute", left: q.x, top: q.y, transform: `translate(-50%,-50%) scale(${drop})`,
            }}>
              <div style={{
                width: r * 2, height: r * 2, borderRadius: "50%", background: "#ef4444",
                border: `${2.5 / S}px solid white`, boxShadow: `0 ${3 / S}px ${8 / S}px rgba(0,0,0,0.6)`,
              }} />
            </div>
          );
        })}
      </div>

      {/* voile + libellé ville courante */}
      <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(6,16,31,0.45), transparent 22%, transparent 70%, rgba(6,16,31,0.85))" }} />
      {t >= INTRO && cur && (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 220 }}>
          <div style={{
            fontFamily: SANS, fontWeight: 900, color: "white", fontSize: 150, letterSpacing: -4,
            textShadow: "0 8px 40px rgba(0,0,0,0.8)",
            transform: `scale(${spring({ frame: frame - (INTRO + curIdx * PER) * fps, fps, config: { damping: 14 } })})`,
          }}>{cur.city}</div>
          <div style={{
            marginTop: 10, background: "#4ade80", color: "#06101f", fontFamily: SANS, fontWeight: 900,
            fontSize: 70, padding: "10px 40px", borderRadius: 50,
          }}>{Math.round(cur.total)}€</div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
