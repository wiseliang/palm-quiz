import {parseAnalysis} from './codex.mjs';
export function registerAnalysisWorker(api,{db,bank,aiSettings,reserve,release,worker=true,batchSize=4}){
 db.exec(`CREATE TABLE IF NOT EXISTS analysis_updates(seq INTEGER PRIMARY KEY AUTOINCREMENT,question_id TEXT UNIQUE NOT NULL REFERENCES questions(id) ON DELETE CASCADE,bank_id TEXT NOT NULL REFERENCES banks(id) ON DELETE CASCADE);CREATE INDEX IF NOT EXISTS idx_analysis_updates_bank ON analysis_updates(bank_id,seq);`);
 let stopped=false,timer,active=0,lastBank=null;const inFlight=new Set(),singleRetry=new Set();
 const cursor=id=>db.prepare('SELECT COALESCE(MAX(seq),0) n FROM analysis_updates WHERE bank_id=?').get(id).n;
 const changed=q=>db.prepare('INSERT OR REPLACE INTO analysis_updates(question_id,bank_id) VALUES(?,?)').run(q.id,q.bank_id);
 api.get('/banks/:id/analysis-progress',(req,res)=>{
  bank(req.params.id,req.user);const after=Math.max(0,Number(req.query.after)||0),rows=db.prepare('SELECT u.seq,q.id,q.analysis,q.status,q.error FROM analysis_updates u JOIN questions q ON q.id=u.question_id WHERE u.bank_id=? AND u.seq>? ORDER BY u.seq LIMIT 100').all(req.params.id,after);
  const counts=db.prepare('SELECT status,count(*) count FROM questions WHERE bank_id=? GROUP BY status').all(req.params.id);
  res.set('Cache-Control','no-store').json({cursor:rows.at(-1)?.seq??after,hasMore:rows.length===100,counts,updates:rows.map(q=>({...q,analysis:q.analysis?JSON.parse(q.analysis):null}))});
 });
 function write(q,status,analysis,error){if(stopped)return false;const saved=db.prepare("UPDATE questions SET status=?,analysis=?,error=? WHERE id=? AND status='running' AND data=?").run(status,analysis?JSON.stringify(analysis):null,error??null,q.id,q.data);if(saved.changes)changed(q);return !!saved.changes;}
 async function tick(){
  if(stopped||active>=2)return false;
  const pending=db.prepare("SELECT * FROM questions WHERE status='pending' ORDER BY rowid LIMIT 200").all().filter(q=>!inFlight.has(q.id));if(!pending.length)return false;
  const first=pending.find(q=>q.bank_id!==lastBank)??pending[0];const size=singleRetry.has(first.id)?1:batchSize;
  const batch=pending.filter(q=>q.bank_id===first.bank_id&&(!singleRetry.has(q.id)||q.id===first.id)).slice(0,size);if(!reserve())return false;
  lastBank=first.bank_id;active++;for(const q of batch){inFlight.add(q.id);db.prepare("UPDATE questions SET status='running',attempts=attempts+1 WHERE id=? AND status='pending'").run(q.id);changed(q);}
  const start=Date.now();console.info('[analysis]',JSON.stringify({event:'start',bank:first.bank_id,count:batch.length}));
  try{
   const owner=db.prepare('SELECT owner FROM banks WHERE id=?').get(first.bank_id).owner;
   const input=batch.map(q=>{const d=JSON.parse(q.data);return{id:q.id,type:d.type,question:d.question,options:d.options,answer:d.answer,originalExplanation:d.explanation};});
   const schema=batch.length===1?'只输出 JSON：{"answer":["答案"],"explanation":"解析","uncertain":false,"knowledgePoints":["知识点"]}':'只输出 JSON：{"results":[{"id":"原题id","answer":["答案"],"explanation":"解析","uncertain":false,"knowledgePoints":["知识点"]}]}。逐题返回，id必须逐字对应，不得遗漏、重复或串题。';
   const evaluated=await aiSettings.ask('分析题目，'+schema+' 每题简明说明判断依据，必要时分析易混选项，不重复抄写已有解析。选择题答案使用选项ID，判断题使用T/F。不修改原答案，发现冲突或不确定时说明。\n'+JSON.stringify(batch.length===1?input[0]:input),owner,undefined,{timeout:batch.length===1?150000:240000,shouldStop:()=>stopped||batch.every(q=>db.prepare('SELECT status FROM questions WHERE id=?').get(q.id)?.status!=='running')});
   if(stopped)return true;
   let results;
   if(batch.length===1)results=[{id:batch[0].id,...parseAnalysis(evaluated.text)}];
   else{let text=evaluated.text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');const parsed=JSON.parse(text);results=parsed.results;if(!Array.isArray(results)||results.length!==batch.length||new Set(results.map(r=>r.id)).size!==batch.length||results.some(r=>!batch.some(q=>q.id===r.id)))throw Error('批量解析结果不完整，将逐题重试');results=results.map(r=>({id:r.id,...parseAnalysis(JSON.stringify(r))}));}
   for(const q of batch){const result=results.find(r=>r.id===q.id),data=JSON.parse(q.data);delete result.id;result.aiSelection=evaluated.selection;result.disputed=result.uncertain||JSON.stringify([...result.answer].sort())!==JSON.stringify([...data.answer].sort());write(q,'done',result);singleRetry.delete(q.id);}
   console.info('[analysis]',JSON.stringify({event:'completed',bank:first.bank_id,count:batch.length,durationMs:Date.now()-start}));
  }catch(e){if(!stopped){for(const q of batch){if(batch.length>1){singleRetry.add(q.id);write(q,'pending',null,null);}else write(q,'failed',null,String(e.message).slice(0,300));}console.error('[analysis]',JSON.stringify({event:'error',count:batch.length,durationMs:Date.now()-start,retryIndividually:batch.length>1,error:e.message}));}}
  finally{for(const q of batch)inFlight.delete(q.id);active--;release();}return true;
 }
 if(worker){timer=setInterval(()=>{void tick();},500);timer.unref();}
 return{tick,cursor,close(){stopped=true;clearInterval(timer);}};
}
