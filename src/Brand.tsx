import React from "react";
import { AbsoluteFill } from "remotion";

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const NAVY = "#0b1020";

// Photo de profil 800x800 (YouTube la recadre en cercle → garder l'essentiel au centre)
export const Logo: React.FC = () => (
  <AbsoluteFill style={{
    background: `radial-gradient(circle at 50% 38%, #1b2a6b 0%, ${NAVY} 70%)`,
    justifyContent: "center", alignItems: "center",
  }}>
    <div style={{ fontSize: 300, lineHeight: 1, transform: "rotate(-8deg)" }}>✈️</div>
    <div style={{
      marginTop: 20, fontFamily: SANS, fontWeight: 900, color: "white",
      fontSize: 120, letterSpacing: -4, lineHeight: 0.92, textAlign: "center",
      textShadow: "0 6px 24px rgba(0,0,0,0.5)",
    }}>VOLS<br />MALINS</div>
    <div style={{ marginTop: 24, width: 260, height: 14, borderRadius: 8, background: "#4ade80" }} />
  </AbsoluteFill>
);

// Bannière 2560x1440. Zone toujours visible (tous écrans) = 1546x423 centrée.
export const Banner: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: NAVY }}>
    <AbsoluteFill style={{
      background: `radial-gradient(1400px 900px at 30% 25%, #1b2a6b 0%, transparent 60%),
                   radial-gradient(1200px 800px at 82% 85%, #0e7490 0%, transparent 55%)`,
    }} />
    {/* zone sûre centrale (1546x423) — tout le contenu tient dedans */}
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div style={{
        width: 1546, height: 423, display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", textAlign: "center",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <span style={{ fontSize: 56 }}>✈️</span>
          <span style={{
            fontFamily: SANS, fontWeight: 900, color: "white", fontSize: 104,
            letterSpacing: -4, lineHeight: 1, textShadow: "0 8px 30px rgba(0,0,0,0.6)",
          }}>VOLS MALINS</span>
        </div>
        <div style={{
          marginTop: 10, fontFamily: SANS, fontWeight: 800, color: "#93c5fd", fontSize: 42,
        }}>Bons plans vols pas chers depuis Charleroi 🇧🇪</div>
        <div style={{
          marginTop: 16, background: "#ef4444", color: "white",
          fontFamily: SANS, fontWeight: 900, fontSize: 34, padding: "10px 28px", borderRadius: 50,
        }}>🗓️ Un nouveau deal chaque jour</div>
      </div>
    </AbsoluteFill>
  </AbsoluteFill>
);
