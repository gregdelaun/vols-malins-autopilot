// Récupère les stats YouTube via API : totaux chaîne + vidéos récentes.
// Nécessite un token avec scope youtube.readonly (relance auth.mjs après maj des scopes).
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { google } from "googleapis";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let cid=process.env.YT_CLIENT_ID, cs=process.env.YT_CLIENT_SECRET, rt=process.env.YT_REFRESH_TOKEN;
if(!cid){const c=JSON.parse(readFileSync(join(ROOT,"secrets/client_secret.json"))).installed;cid=c.client_id;cs=c.client_secret;}
if(!rt&&existsSync(join(ROOT,"secrets/token.json")))rt=JSON.parse(readFileSync(join(ROOT,"secrets/token.json"))).refresh_token;
const o=new google.auth.OAuth2(cid,cs);o.setCredentials({refresh_token:rt});
const yt=google.youtube({version:"v3",auth:o});

// Chaîne + playlist uploads
const ch=await yt.channels.list({part:["snippet","statistics","contentDetails"],mine:true});
const c=ch.data.items[0];const st=c.statistics;
console.log(`\n📺 ${c.snippet.title}`);
console.log(`   👥 ${st.subscriberCount} abonnés · 👁 ${st.viewCount} vues totales · 🎬 ${st.videoCount} vidéos\n`);

const uploads=c.contentDetails.relatedPlaylists.uploads;
const pl=await yt.playlistItems.list({part:["contentDetails"],playlistId:uploads,maxResults:15});
const ids=pl.data.items.map(i=>i.contentDetails.videoId);
if(ids.length){
  const v=await yt.videos.list({part:["snippet","statistics","status"],id:ids});
  console.log("Dernières vidéos :");
  for(const x of v.data.items){const s=x.statistics||{};
    console.log(`  ${(x.status.privacyStatus||"").padEnd(8)} 👁 ${String(s.viewCount||0).padStart(5)} · 👍 ${String(s.likeCount||0).padStart(3)} · 💬 ${String(s.commentCount||0).padStart(3)} · ${x.snippet.title.slice(0,50)}`);}
}
