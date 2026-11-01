import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const FLAG: Record<string, string> = {
  Italie: "🇮🇹", Suède: "🇸🇪", Hongrie: "🇭🇺", Espagne: "🇪🇸", France: "🇫🇷",
  Portugal: "🇵🇹", Allemagne: "🇩🇪", Grèce: "🇬🇷", "Royaume-Uni": "🇬🇧", Pologne: "🇵🇱",
};

type Deal = { city: string; country: string; total: number; iata: string };
type Props = {
  fares: { deals: Deal[] };
  photos: { hasPhotos: boolean; map?: Record<string, string[]> };
};

// Miniature 1280x720 : photo + gros prix + ville. Lisible en tout petit.
export const Thumbnail: React.FC<Props> = ({ fares, photos }) => {
  const best = fares.deals[0];
  const img = photos.hasPhotos && photos.map?.[best.iata]?.[0]
    ? staticFile(photos.map[best.iata][0]) : undefined;
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b1020" }}>
      {img && <Img src={img} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      <AbsoluteFill style={{
        background: "linear-gradient(to right, rgba(8,11,25,0.92) 38%, rgba(8,11,25,0.1) 75%)",
      }} />
      {/* bandeau rouge haut */}
      <div style={{
        position: "absolute", top: 40, left: 40, background: "#ef4444", color: "white",
        fontFamily: SANS, fontWeight: 900, fontSize: 46, padding: "14px 32px", borderRadius: 16,
        letterSpacing: 1, boxShadow: "0 8px 30px rgba(0,0,0,0.5)",
      }}>✈️ DÉPART {((fares as any).originCity || "Charleroi").toUpperCase()}</div>

      <div style={{ position: "absolute", left: 50, top: 150, width: 760 }}>
        <div style={{ fontSize: 56 }}>{FLAG[best.country] ?? "🌍"}</div>
        <div style={{
          fontFamily: SANS, fontWeight: 900, color: "white", fontSize: 108, lineHeight: 0.9,
          letterSpacing: -4, textShadow: "0 6px 30px rgba(0,0,0,0.8)",
        }}>{best.city}</div>
        <div style={{
          fontFamily: SANS, fontWeight: 900, color: "white", fontSize: 60, marginTop: 14,
          textShadow: "0 4px 20px rgba(0,0,0,0.8)",
        }}>dès</div>
        <div style={{
          fontFamily: SANS, fontWeight: 900, color: "#4ade80", fontSize: 180, lineHeight: 0.85,
          textShadow: "0 10px 40px rgba(74,222,128,0.5)",
        }}>{Math.round(best.total)}€</div>
        <div style={{
          display: "inline-block", marginTop: 14, background: "white", color: "#0b1020",
          fontFamily: SANS, fontWeight: 900, fontSize: 44, padding: "10px 26px", borderRadius: 14,
        }}>ALLER-RETOUR</div>
      </div>

      {/* pastille nombre de destinations */}
      <div style={{
        position: "absolute", right: 46, bottom: 46, background: "#2563eb", color: "white",
        fontFamily: SANS, fontWeight: 900, fontSize: 60, width: 190, height: 190, borderRadius: "50%",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        boxShadow: "0 10px 40px rgba(0,0,0,0.6)", textAlign: "center", lineHeight: 1,
      }}>
        <span style={{ fontSize: 86 }}>{fares.deals.length}</span>
        <span style={{ fontSize: 34 }}>VOLS</span>
      </div>
    </AbsoluteFill>
  );
};
