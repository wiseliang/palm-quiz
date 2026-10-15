import {createApp} from '../server/index.mjs';
const s=createApp({worker:false});
const aiHome=process.env.DATA_DIR;
const {Codex}=await import('../server/codex.mjs');
const ai=new Codex({cwd:(aiHome??new URL('../data',import.meta.url).pathname)+'/ai-workspace'});
ai.home=(aiHome??new URL('../data',import.meta.url).pathname)+'/codex-home';
try{const answer=await ai.ask('只回答：掌心刷题连接成功。');console.log(answer);}catch(e){console.error(e.message);process.exitCode=1;}finally{ai.close();s.close();}
