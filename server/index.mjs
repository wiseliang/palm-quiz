import {registerBankStudy} from './bank-study.mjs';
import {registerLearningMethods} from './learning-methods.mjs';
import {registerChatMedia} from './chat-media.mjs';
import {mathInstructions} from './math-instructions.mjs';
import express from 'express';
import multer from 'multer';
import {randomBytes,randomUUID,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {mkdirSync,existsSync,writeFileSync,symlinkSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {openDb} from './db.mjs';
import {normalizeQuestion,grade,validateAnswer} from './domain.mjs';
import {importFile} from './importer.mjs';
import {registerAiImports} from './ai-import.mjs';
import {registerAnalysisWorker} from './analysis-worker.mjs';
import {registerChatReplies} from './chat-replies.mjs';
import {registerAiSettings} from './ai-settings.mjs';
import {IMPORT_LIMITS} from './import-limits.mjs';
import {registerStudyTaxonomy} from './study-taxonomy.mjs';
import {listChats} from './chat-list.mjs';
import {registerChapterStudy} from './chapter-study.mjs';
import {Codex} from './codex.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const hash=s=>createHash('sha256').update(s).digest('hex');
const encode=p=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,32).toString('hex');};
const verify=(p,v)=>{try{let[s,h]=v.split(':');return timingSafeEqual(Buffer.from(h,'hex'),scryptSync(p,s,32));}catch{return false;}};
const fail=(status,message)=>Object.assign(Error(message),{status});
export function createApp({dataDir=process.env.DATA_DIR??path.join(root,'data'),ai,worker=true,adminPassword=process.env.ADMIN_PASSWORD,analysisBatchSize=worker?4:1,photoProvider,mediaCache}={}){
 const db=openDb(dataDir),app=express();
 const aiHome=path.join(dataDir,'codex-home');mkdirSync(aiHome,{recursive:true,mode:0o700});
 const authPath='/home/codex/.codex/auth.json';if(existsSync(authPath)&&!existsSync(path.join(aiHome,'auth.json')))symlinkSync(authPath,path.join(aiHome,'auth.json'));
 if(!existsSync(path.join(aiHome,'config.toml')))writeFileSync(path.join(aiHome,'config.toml'),'[features]\nshell_tool = false\n',{mode:0o600});
 let aiActive=0;
 const codex=ai??new Codex({cwd:path.join(dataDir,'ai-workspace')});
 if(!ai)codex.home=aiHome;
 if(!db.prepare('SELECT 1 FROM users LIMIT 1').get()){
  const pass=adminPassword??randomBytes(15).toString('base64url');
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(randomUUID(),'admin',encode(pass),'admin',Date.now());
  if(!adminPassword)writeFileSync(path.join(dataDir,'initial-admin.txt'),`账号：admin\n密码：${pass}\n首次登录后请修改密码。\n`,{mode:0o600});
 }
 db.exec("UPDATE questions SET status='pending' WHERE status='running'");
 app.disable('x-powered-by');app.set('trust proxy','loopback');app.use(express.json({limit:IMPORT_LIMITS.maxJsonBytes}));
 app.use((req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'"});next();});
 const api=express.Router();app.use('/api',api);
 const get=(sql,...args)=>db.prepare(sql).get(...args),all=(sql,...args)=>db.prepare(sql).all(...args),run=(sql,...args)=>db.prepare(sql).run(...args);
 const rates=new Map();function limit(key,n,ms){let r=rates.get(key);if(!r||r.until<Date.now()){r={n:0,until:Date.now()+ms};rates.set(key,r);}if(++r.n>n)throw fail(429,'请求过于频繁，请稍后再试');if(rates.size>5000)for(const[k,v]of rates)if(v.until<Date.now())rates.delete(k);}
 api.get('/health',(_req,res)=>res.json({ok:true,version:'0.19.3'}));
 api.post('/login',(req,res)=>{limit('login:'+req.ip,15,600000);const{username,password}=req.body??{};if(typeof username!=='string'||typeof password!=='string'||password.length>200)throw fail(400,'账号或密码格式无效');const u=get('SELECT * FROM users WHERE username=?',username);if(!u||!verify(password,u.password))throw fail(401,'账号或密码错误');const token=randomBytes(32).toString('base64url');run('INSERT INTO sessions VALUES(?,?,?)',hash(token),u.id,Date.now()+30*86400000);res.json({token,user:{id:u.id,username:u.username,role:u.role}});});
 api.use((req,_res,next)=>{const token=(req.headers.authorization??'').replace(/^Bearer /,'');const u=get('SELECT u.id,u.username,u.role FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token=? AND s.expires>?',hash(token),Date.now());if(!u)return next(fail(401,'请先登录'));req.user=u;next();});
 const aiSettings=registerAiSettings(api,{db,codex,fail});
 api.get('/import-limits',(_req,res)=>res.json(IMPORT_LIMITS));
 api.get('/me',(req,res)=>res.json(req.user));
 api.post('/logout',(req,res)=>{run('DELETE FROM sessions WHERE token=?',hash((req.headers.authorization??'').replace(/^Bearer /,'')));res.json({ok:true});});
 api.post('/password',(req,res)=>{const{current,password}=req.body??{};const u=get('SELECT * FROM users WHERE id=?',req.user.id);if(typeof current!=='string'||current.length>200||!verify(current,u.password))throw fail(400,'原密码错误');if(typeof password!=='string'||password.length<8||password.length>128)throw fail(400,'新密码需为 8–128 位');run('UPDATE users SET password=? WHERE id=?',encode(password),u.id);run('DELETE FROM sessions WHERE user_id=? AND token<>?',u.id,hash((req.headers.authorization??'').replace(/^Bearer /,'')));res.json({ok:true});});
 const admin=(req,_res,next)=>req.user.role==='admin'?next():next(fail(403,'仅管理员可操作'));
 api.get('/users',admin,(_req,res)=>res.json(all('SELECT id,username,role,created FROM users')));
 api.post('/users',admin,(req,res)=>{let{username,password}=req.body??{};if(typeof username!=='string'||!/^.{2,30}$/.test(username)||typeof password!=='string'||password.length<8||password.length>128)throw fail(400,'账号 2–30 字，密码 8–128 位');if(get('SELECT 1 FROM users WHERE username=?',username))throw fail(409,'账号已存在');run('INSERT INTO users VALUES(?,?,?,?,?)',randomUUID(),username,encode(password),'user',Date.now());res.json({ok:true});});
 const bank=(id,u,write=false)=>{const b=get('SELECT * FROM banks WHERE id=?',id);if(!b||((write||!b.shared)&&b.owner!==u.id))throw fail(404,'题库不存在或无权访问');return b;};
 const question=(id,u)=>{const q=get('SELECT q.* FROM questions q JOIN banks b ON b.id=q.bank_id WHERE q.id=? AND (b.owner=? OR b.shared=1)',id,u.id);if(!q)throw fail(404,'题目不存在或无权访问');return {...q,...JSON.parse(q.data),analysis:q.analysis?JSON.parse(q.analysis):null};};
 function questions(id,u){bank(id,u);return all('SELECT * FROM questions WHERE bank_id=? ORDER BY rowid',id).map(q=>({...JSON.parse(q.data),bankId:id,analysis:q.analysis?JSON.parse(q.analysis):null,status:q.status,error:q.error}));}
 const studyTaxonomy=registerStudyTaxonomy(api,{db,bank,questions,aiSettings,fail,limit,worker,reserve:()=>{if(aiActive>=2)return false;aiActive++;return true;},release:()=>aiActive--});
 const learningMethods=registerLearningMethods(api,{db,bank,questions,aiSettings,fail,limit,worker,reserve:()=>{if(aiActive>=2)return false;aiActive++;return true;},release:()=>aiActive--});
 const chapterStudy=registerChapterStudy(api,{db,bank,questions,fail,taxonomy:studyTaxonomy.snapshot});
 const bankStudy=registerBankStudy(api,{db,bank,questions,aiSettings,fail,limit,worker,reserve:()=>{if(aiActive>=2)return false;aiActive++;return true;},release:()=>aiActive--});
 api.get('/banks',(req,res)=>res.json(all('SELECT b.*,u.username AS ownerName,(SELECT COUNT(*) FROM questions WHERE bank_id=b.id) AS count,(SELECT COUNT(*) FROM questions WHERE bank_id=b.id AND status=\'done\') AS analyzed FROM banks b JOIN users u ON b.owner=u.id WHERE b.owner=? OR b.shared=1 ORDER BY b.created DESC',req.user.id)));
 api.get('/banks/:id',(req,res)=>res.json({bank:bank(req.params.id,req.user),questions:questions(req.params.id,req.user),analysisCursor:analysisWorker.cursor(req.params.id),taxonomy:studyTaxonomy.snapshot(req.params.id)}));
 const uploadDir=path.join(dataDir,'uploads');mkdirSync(uploadDir,{recursive:true,mode:0o700});
 const incoming=multer({storage:multer.diskStorage({destination:uploadDir,filename:(_req,_file,done)=>done(null,randomUUID())}),limits:{fileSize:IMPORT_LIMITS.maxFileBytes,files:1,fields:8,fieldSize:IMPORT_LIMITS.maxSourceChars*4}});
 const upload={single:name=>{const receive=incoming.single(name);return (req,res,next)=>receive(req,res,err=>{if(req.file?.path){const filePath=req.file.path;const clean=()=>void rm(filePath,{force:true}).catch(()=>{});res.once('finish',clean);res.once('close',clean);}next(err);});}};

 const aiImports=registerAiImports(api,{db,codex,aiSettings,upload,dataDir,limit,fail,worker,reserve:()=>{if(aiActive>=2)return false;aiActive++;return true;},release:()=>aiActive--});
 api.post('/imports/preview',upload.single('file'),async(req,res)=>{limit('import:'+req.user.id,10,600000);if(!req.file&&!String(req.body?.text??'').trim())throw fail(400,'请选择题库文件或粘贴题目');if(req.file&&String(req.body?.text??'').trim())throw fail(400,'文件与粘贴内容请选择一种');let parsed;try{parsed=await importFile(req.file??{originalname:'粘贴题目.txt',buffer:Buffer.from(String(req.body.text))});}catch(e){throw fail(400,e.message);}const id=randomUUID();run('DELETE FROM previews WHERE created<?',Date.now()-86400000);run('INSERT INTO previews VALUES(?,?,?,?)',id,req.user.id,JSON.stringify(parsed),Date.now());res.json({id,...parsed});});
 api.post('/imports/commit',(req,res)=>{
  const {previewId,title,shared,questions:edited}=req.body??{};const p=get('SELECT * FROM previews WHERE id=? AND user_id=?',previewId??'',req.user.id);if(!p)throw fail(404,'导入预览不存在，请重新上传');
  if(typeof title!=='string'||!title.trim()||title.length>100)throw fail(400,'请填写 1–100 字题库名称');
  if(req.body.analysisMode!==undefined&&!['missing','none','all'].includes(req.body.analysisMode))throw fail(400,'请选择有效的解析生成方式');const previewData=JSON.parse(p.data);const raw=edited??previewData.questions;if(!Array.isArray(raw)||!raw.length||raw.length>IMPORT_LIMITS.maxQuestions)throw fail(400,`题目数量无效，单次最多 ${IMPORT_LIMITS.maxQuestions} 题`);let qs;try{qs=raw.map((r,i)=>normalizeQuestion({...r,id:randomUUID()},i));}catch(e){throw fail(400,e.message);}
  if(previewData.mode==='ai'&&qs.some(q=>q.needsReview||q.answerSource==='ai')&&req.body.confirmAiAnswers!==true)throw fail(400,'请先确认 AI 补全答案及待核对题目，再正式导入');
  const id=randomUUID();db.exec('BEGIN');try{run('INSERT INTO banks VALUES(?,?,?,?,?)',id,req.user.id,title.trim(),shared?1:0,Date.now());for(const q of qs){const generate=req.body.analysisMode==='all'||(req.body.analysisMode!=='none'&&!q.explanation.trim());run('INSERT INTO questions(id,bank_id,data,status) VALUES(?,?,?,?)',q.id,id,JSON.stringify(q),generate?'pending':q.explanation.trim()?'original':'skipped');}run('DELETE FROM previews WHERE id=?',p.id);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}res.json({id,count:qs.length});
 });
 api.patch('/banks/:id',(req,res)=>{const b=bank(req.params.id,req.user,true);run('UPDATE banks SET shared=? WHERE id=?',req.body.shared?1:0,b.id);res.json({ok:true});});
 api.get('/banks/:id/jobs',(req,res)=>{bank(req.params.id,req.user);res.json(all('SELECT status,COUNT(*) AS count FROM questions WHERE bank_id=? GROUP BY status',req.params.id));});
 api.post('/banks/:id/jobs',(req,res)=>{bank(req.params.id,req.user,true);const action=req.body.action;if(action==='cancel')run("UPDATE questions SET status='cancelled' WHERE bank_id=? AND status IN ('pending','running')",req.params.id);else if(action==='retry')run("UPDATE questions SET status='pending',error=NULL WHERE bank_id=? AND status IN ('failed','cancelled')",req.params.id);else throw fail(400,'操作无效');res.json({ok:true});});
 api.patch('/questions/:id',(req,res)=>{const q=question(req.params.id,req.user);bank(q.bank_id,req.user,true);let edited;try{edited=normalizeQuestion({...req.body,id:q.id});}catch(e){throw fail(400,e.message);}run("UPDATE questions SET data=?,analysis=NULL,status='pending',error=NULL WHERE id=?",JSON.stringify(edited),q.id);res.json(edited);});
 api.get('/records',(req,res)=>res.json({attempts:all('SELECT a.*,q.bank_id AS bankId FROM attempts a JOIN questions q ON q.id=a.question_id JOIN banks b ON b.id=q.bank_id WHERE a.user_id=? AND (b.owner=? OR b.shared=1) ORDER BY a.created DESC LIMIT 20000',req.user.id,req.user.id).map(a=>({...a,answer:JSON.parse(a.answer),result:JSON.parse(a.result)})),favorites:all('SELECT f.question_id FROM favorites f JOIN questions q ON q.id=f.question_id JOIN banks b ON b.id=q.bank_id WHERE f.user_id=? AND (b.owner=? OR b.shared=1)',req.user.id,req.user.id).map(f=>f.question_id)}));
 api.post('/attempts',(req,res)=>{const rows=req.body.records;if(!Array.isArray(rows)||rows.length>500)throw fail(400,'最多同步 500 条记录');const conflicts=[],seen=new Set();for(const r of rows){if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id||seen.has(r.id)||r.id.length>100||!Array.isArray(r.answer)||JSON.stringify(r.answer).length>20000)throw fail(400,'答题记录无效');seen.add(r.id);const q=question(r.questionId,req.user);try{validateAnswer(q,r.answer);grade(q,r.answer,r.selfScore);}catch(e){throw fail(400,e.message);}const old=get('SELECT user_id,question_id,answer,exam_id FROM attempts WHERE id=?',r.id);if(old&&(old.user_id!==req.user.id||old.question_id!==q.id||old.answer!==JSON.stringify(r.answer)||old.exam_id!==null))conflicts.push(r.id);}if(conflicts.length)throw Object.assign(fail(409,'记录编号与已同步作答冲突，请为新的作答使用新编号'),{conflictIds:conflicts});db.exec('BEGIN');try{for(const r of rows){const q=question(r.questionId,req.user);const result=grade(q,r.answer,r.selfScore);run("INSERT INTO attempts VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET result=excluded.result WHERE attempts.user_id=excluded.user_id AND attempts.question_id=excluded.question_id AND attempts.answer=excluded.answer AND attempts.exam_id IS NULL AND json_extract(excluded.result,'$.method')='self'",r.id,req.user.id,q.id,JSON.stringify(r.answer),JSON.stringify(result),Date.now());}db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}res.json({ok:true,ids:rows.map(r=>r.id)});});
 api.post('/attempts/:id/self-score',(req,res)=>{const a=get('SELECT * FROM attempts WHERE id=? AND user_id=?',req.params.id,req.user.id);if(!a)throw fail(404,'答题记录不存在');const q=question(a.question_id,req.user);if(q.type!=='essay')throw fail(400,'此题不支持自评');let result;try{result=grade(q,JSON.parse(a.answer),req.body.score);}catch(e){throw fail(400,e.message);}if(result.score===null)throw fail(400,'请选择自评分数');run('UPDATE attempts SET result=? WHERE id=?',JSON.stringify(result),a.id);if(a.exam_id){const e=get('SELECT * FROM exams WHERE id=? AND user_id=?',a.exam_id,req.user.id);const rows=all('SELECT result FROM attempts WHERE exam_id=? AND user_id=?',a.exam_id,req.user.id).map(x=>JSON.parse(x.result));const total=JSON.parse(e.questions).length,pending=rows.filter(x=>x.score===null).length;run('UPDATE exams SET result=? WHERE id=?',JSON.stringify({score:Math.round(rows.reduce((sum,x)=>sum+(x.score??0),0)/total*100),total,pending,notice:pending?'包含未自评简答题':'包含简答题自评分数'}),e.id);}res.json({ok:true,result});});
 api.put('/favorites/:id',(req,res)=>{question(req.params.id,req.user);if(req.body.value)run('INSERT OR IGNORE INTO favorites VALUES(?,?)',req.user.id,req.params.id);else run('DELETE FROM favorites WHERE user_id=? AND question_id=?',req.user.id,req.params.id);res.json({ok:true});});
 api.get('/chats',(req,res)=>res.set('Cache-Control','no-store').json(listChats(db,req.user.id)));
 api.post('/chats',(req,res)=>{const qid=req.body.questionId??null;if(qid)question(qid,req.user);const id=randomUUID();run('INSERT INTO chats VALUES(?,?,?,?,?)',id,req.user.id,qid,Date.now(),qid?'题目追问':'学习答疑');res.json({id});});
 const chat=(id,u)=>{const c=get('SELECT * FROM chats WHERE id=? AND user_id=?',id,u.id);if(!c)throw fail(404,'对话不存在');if(c.question_id)question(c.question_id,u);chapterStudy.describe(c,u);bankStudy.describe(c,u);return c;};
 const chatMedia=registerChatMedia(api,{db,chat,dataDir,fail,limit,worker,photoProvider,cachePolicy:mediaCache});
 api.get('/chats/:id',(req,res)=>{const c=chat(req.params.id,req.user);res.set('Cache-Control','no-store').json({chat:c,study:bankStudy.describe(c,req.user)??chapterStudy.describe(c,req.user),media:chatMedia.list(c.id),messages:all('SELECT * FROM messages WHERE chat_id=? ORDER BY rowid',c.id),reply:chatReplies.snapshot(c.id)});});
 const busy=new Set();
 const chatReplies=registerChatReplies(api,{db,chat,question,onVisuals:chatMedia.queue,studyPrompt:(c,u,text)=>chapterStudy.prompt(c,u)+bankStudy.prompt(c,u,text),aiSettings,fail,limit,busy,reserve:()=>{if(aiActive>=3)return false;aiActive++;return true;},release:()=>aiActive--});
 api.post('/chats/:id/messages',async(req,res)=>{
  const c=chat(req.params.id,req.user),text=req.body.text;if(typeof text!=='string'||!text.trim()||text.length>4000)throw fail(400,'请输入 1–4000 字问题');limit('chat:'+req.user.id,20,600000);if(busy.has(c.id)||aiActive>=3)throw fail(429,'AI 正在处理其他请求，请稍后重试');busy.add(c.id);aiActive++;
  try{const history=all('SELECT role,text FROM messages WHERE chat_id=? ORDER BY rowid DESC LIMIT 16',c.id).reverse();const q=c.question_id?question(c.question_id,req.user):null;const aiAnswer=await aiSettings.ask('请用中文回答学习问题，清楚解释推理，不冒充参考答案。'+mathInstructions+chapterStudy.prompt(c,req.user)+bankStudy.prompt(c,req.user,text)+'\n'+JSON.stringify({question:q?{type:q.type,question:q.question,options:q.options,answer:q.answer,analysis:q.analysis}:null,history,message:text}),req.user.id);const answer=aiAnswer.text;db.exec('BEGIN');try{run('INSERT INTO messages VALUES(?,?,?,?,?)',randomUUID(),c.id,'user',text,Date.now());run('INSERT INTO messages VALUES(?,?,?,?,?)',randomUUID(),c.id,'assistant',answer,Date.now());db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}res.json({text:answer,aiSelection:aiAnswer.selection});}catch(e){throw fail(502,e.message);}finally{busy.delete(c.id);aiActive--;}
 });
 api.post('/questions/:id/grade',async(req,res)=>{const q=question(req.params.id,req.user);if(!['blank','essay'].includes(q.type))throw fail(400,'此题使用自动评分');const answer=req.body.answer;if(typeof answer!=='string'||answer.length>6000)throw fail(400,'作答过长');limit('grade:'+req.user.id,10,600000);if(aiActive>=3)throw fail(429,'AI 繁忙');aiActive++;try{const evaluated=await aiSettings.ask('请根据参考答案对用户作答给出参考分（0–100）及理由，明确仅作辅助评分，不修改原答案。\n'+JSON.stringify({question:q.question,reference:q.answer,answer}),req.user.id);res.json({text:evaluated.text,aiSelection:evaluated.selection});}finally{aiActive--;}});
 api.post('/exams',(req,res)=>{const b=bank(req.body.bankId,req.user);let qs=questions(b.id,req.user);const count=Math.min(Math.max(Number(req.body.count)||20,1),100,qs.length),minutes=Math.min(Math.max(Number(req.body.minutes)||30,1),180);qs=qs.map(q=>({q,r:Math.random()})).sort((a,b)=>a.r-b.r).slice(0,count).map(x=>x.q.id);if(!qs.length)throw fail(400,'题库为空');const id=randomUUID(),now=Date.now();run('INSERT INTO exams(id,user_id,bank_id,questions,started,deadline) VALUES(?,?,?,?,?,?)',id,req.user.id,b.id,JSON.stringify(qs),now,now+minutes*60000);res.json({id});});
 const exam=(id,u)=>{const e=get('SELECT * FROM exams WHERE id=? AND user_id=?',id,u.id);if(!e)throw fail(404,'考试不存在');bank(e.bank_id,u);return {...e,questions:JSON.parse(e.questions),answers:JSON.parse(e.answers),result:e.result?JSON.parse(e.result):null};};
 api.get('/exams',(req,res)=>res.json(all('SELECT id,started,deadline,submitted,result FROM exams WHERE user_id=? ORDER BY started DESC LIMIT 50',req.user.id).map(e=>({...e,result:e.result?JSON.parse(e.result):null}))));
 api.get('/exams/:id',(req,res)=>res.json(exam(req.params.id,req.user)));
 api.put('/exams/:id',(req,res)=>{const e=exam(req.params.id,req.user);if(e.submitted||Date.now()>e.deadline)throw fail(409,'考试已交卷或已到截止时间');const a=req.body.answers;if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(id=>!e.questions.includes(id))||JSON.stringify(a).length>100000)throw fail(400,'答卷无效');for(const[id,answer]of Object.entries(a)){try{validateAnswer(question(id,req.user),answer);}catch(err){throw fail(400,err.message);}}run('UPDATE exams SET answers=? WHERE id=?',JSON.stringify(a),e.id);res.json({ok:true});});
 api.post('/exams/:id/submit',(req,res)=>{const e=exam(req.params.id,req.user);if(e.submitted)return res.json(e);let score=0,pending=0;db.exec('BEGIN');try{for(const id of e.questions){const q=question(id,req.user),answer=e.answers[id]??[];if(!Array.isArray(answer))throw fail(400,'答卷格式无效');const r=grade(q,answer);score+=r.score??0;if(r.score===null)pending++;run('INSERT OR IGNORE INTO attempts VALUES(?,?,?,?,?,?,?)',e.id+':'+id,req.user.id,id,JSON.stringify(answer),JSON.stringify(r),Date.now(),e.id);}const result={score:Math.round(score/e.questions.length*100),total:e.questions.length,pending,notice:pending?'简答题待自评，此分数仅含已自动评分题目':''};run('UPDATE exams SET submitted=?,result=? WHERE id=?',Date.now(),JSON.stringify(result),e.id);db.exec('COMMIT');res.json(exam(e.id,req.user));}catch(err){db.exec('ROLLBACK');throw err;}});
 const analysisWorker=registerAnalysisWorker(api,{db,bank,aiSettings,worker,batchSize:analysisBatchSize,reserve:()=>{if(aiActive>=2)return false;aiActive++;return true;},release:()=>aiActive--});
 app.use(express.static(path.join(root,'web'),{index:'index.html',maxAge:0}));
 app.use((err,_req,res,_next)=>{res.status(err.code==='LIMIT_FILE_SIZE'?413:err.status??500).json({...((err.status===409&&err.conflictIds)?{conflictIds:err.conflictIds}:{}),error:err.code==='LIMIT_FILE_SIZE'?`文件不能超过 ${Math.floor(IMPORT_LIMITS.maxFileBytes/1024/1024)}MB`:err.status?err.message:'处理失败，请稍后重试'});});
 return {app,db,bankStudy,learning:learningMethods,media:chatMedia,taxonomy:studyTaxonomy,tick:analysisWorker.tick,tickAiImport:aiImports.tick,close:()=>{bankStudy.close();learningMethods.close();chatMedia.close();studyTaxonomy.close();analysisWorker.close();aiImports.close();chatReplies.close();codex.close?.();db.close();}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const server=createApp();const listener=server.app.listen(Number(process.env.PORT??4526),'127.0.0.1',err=>{if(err){console.error('服务启动失败',err.code);process.exit(1);}console.log('掌心刷题服务已启动');});process.on('SIGTERM',()=>{listener.close();server.close();process.exit(0);});}
