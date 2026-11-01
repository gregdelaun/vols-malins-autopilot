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
const ids=(process.argv[2]||"TGJqFYnZNOI,cMeA_KuAlN8,z43ootq47qI,adTJ6t87X1Y,O7DkGol-8UI").split(",");
const r=await yt.videos.list({part:["snippet","statistics","status"],id:ids});
console.log("=== Vidéos Vols Malins ===");
for(const v of r.data.items){const s=v.statistics||{};
  console.log(`${(v.status.privacyStatus||"").padEnd(8)} | 👁 ${String(s.viewCount||0).padStart(4)} vues | 👍 ${s.likeCount||0} | 💬 ${s.commentCount||0} | https://youtu.be/${v.id}`);}
