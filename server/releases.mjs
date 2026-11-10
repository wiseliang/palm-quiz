import path from 'node:path';
import {readFile} from 'node:fs/promises';
export const defaultReleaseDir=process.env.PALM_RELEASE_DIR??'/home/codex/.local/share/palm-quiz-releases';
export function registerReleases(app,{releaseDir=defaultReleaseDir}={}){
 app.get(/^\/release$/,(_req,res)=>res.redirect(302,'release/'));
 const versionPattern=/^\d+\.\d+\.\d+$/;
 const metadata=async()=>{const m=JSON.parse(await readFile(path.join(releaseDir,'latest.json'),'utf8'));if(!versionPattern.test(m.version)||m.file!==`palm-quiz-v${m.version}.apk`)throw Error('Invalid release');return m;};
 app.get('/release/latest.json',async(_req,res)=>{res.set('Cache-Control','no-store');try{const m=await metadata();const {certificateSha256,...publicData}=m;res.json(publicData);}catch{res.status(503).json({error:'安装包暂未发布，请稍后重试'});}});
 app.get('/release/latest.apk',async(_req,res)=>{res.set('Cache-Control','no-store');try{const m=await metadata();res.type('application/vnd.android.package-archive');res.download(path.join(releaseDir,m.file),`掌心刷题_v${m.version}.apk`,{dotfiles:'allow'},err=>{if(err&&!res.headersSent)res.status(503).type('text/plain').send('安装包暂不可用，请稍后重试');});}catch{res.status(503).type('text/plain').send('安装包暂未发布，请稍后重试');}});
 app.get('/release/downloads/:file',async(req,res)=>{const match=/^palm-quiz-v(\d+\.\d+\.\d+)\.apk$/.exec(req.params.file);if(!match)return res.status(404).end();res.set('Cache-Control','public, max-age=31536000, immutable');res.type('application/vnd.android.package-archive');res.download(path.join(releaseDir,req.params.file),`掌心刷题_v${match[1]}.apk`,{dotfiles:'allow'},err=>{if(err&&!res.headersSent)res.status(404).end();});});
}
