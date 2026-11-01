// À LANCER UNE SEULE FOIS, en local, par toi : génère le refresh token YouTube.
// Flux "loopback" (recommandé Desktop) : un mini-serveur local capte le code,
// aucun copier-coller. Ouvre l'URL affichée, connecte-toi au compte "Vols Malins",
// autorise → secrets/token.json est écrit automatiquement.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { google } from "googleapis";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, "..");
const cred = JSON.parse(readFileSync(join(ROOT, "secrets", "client_secret.json"), "utf8"));
const { client_id, client_secret } = cred.installed || cred.web;

const PORT = Number(process.env.AUTH_PORT || 4777);
const redirect = `http://localhost:${PORT}`;
const oauth2 = new google.auth.OAuth2(client_id, client_secret, redirect);
const url = oauth2.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly", // lecture vues/stats
    "https://www.googleapis.com/auth/yt-analytics.readonly", // rétention, durée de visionnage
  ],
});

const server = createServer(async (req, res) => {
  if (!req.url.startsWith("/?")) { res.end("…"); return; }
  const code = new URL(req.url, redirect).searchParams.get("code");
  try {
    const { tokens } = await oauth2.getToken(code);
    writeFileSync(join(ROOT, "secrets", "token.json"), JSON.stringify(tokens, null, 2));
    res.end("✅ C'est bon ! Tu peux fermer cet onglet et revenir au terminal.");
    console.log("\n✓ secrets/token.json écrit. L'upload auto est prêt.");
    console.log(tokens.refresh_token ? "refresh_token OK (à mettre en secret GitHub)." : "⚠ pas de refresh_token.");
  } catch (e) {
    res.end("Erreur : " + e.message);
    console.error("\n✗ échec :", e.message);
  } finally {
    server.close();
    setTimeout(() => process.exit(0), 300);
  }
});

server.listen(PORT, () => {
  console.log("\n1) Ouvre cette URL, connecte-toi au compte de la CHAÎNE « Vols Malins », autorise :\n");
  console.log(url + "\n");
  console.log(`2) Rien à copier : la redirection vers ${redirect} fait le reste automatiquement.\n`);
});
