import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import {createApp} from '../server/index.mjs';
import {extractDocument} from '../server/importer.mjs';
import {chunkDocument,answerContext,buildAiPreview,parseImportOutput} from '../server/ai-import.mjs';

const text='数学小测\n第一题：哪个是偶数？ （A）3 （B）4\n第二题：一年有几个月？\n参考答案\n第一题参考 B\n第二题：12';
const original={type:'single',question:'哪个是偶数？',options:[{id:'A',text:'3'},{id:'B',text:'4'}],answer:['B'],chapter:'数学',answerSource:'original',sourceQuote:'第一题参考 B',needsReview:false};
const output={questions:[original,{type:'blank',question:'一年有几个月？',options:[],answer:['12'],answerSource:'ai',needsReview:true}],complete:true,warnings:[]};
async function setup(t,ask=async()=>JSON.stringify(output)){
 const dir=await mkdtemp(path.join(os.tmpdir(),'pq-ai-test-'));let app=createApp({dataDir:dir,worker:false,adminPassword:'TestPassword123!',ai:{listModels:async()=>[{model:process.env.QUIZ_MODEL||'test-default',displayName:'测试默认模型',isDefault:true,supportedReasoningEfforts:[{reasoningEffort:'low',description:'测试'}],defaultReasoningEffort:'low'}],ask}});let listener=app.app.listen(0,'127.0.0.1');await new Promise(r=>listener.once('listening',r));
 let base='http://127.0.0.1:'+listener.address().port+'/api/';
 const r=async(route,{token,body,method=body?'POST':'GET'}={})=>{const headers=token?{Authorization:'Bearer '+token}:{};if(body&&!(body instanceof FormData))headers['Content-Type']='application/json';const res=await fetch(base+route,{method,headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json()};};
 const admin=(await r('login',{body:{username:'admin',password:'TestPassword123!'}})).data;
 t.after(async()=>{await new Promise(resolve=>listener.close(resolve));app.close();await rm(dir,{recursive:true,force:true});});
 return {dir,r,admin,get app(){return app;},restart:async()=>{await new Promise(resolve=>listener.close(resolve));app.close();app=createApp({dataDir:dir,worker:false,ai:{listModels:async()=>[{model:process.env.QUIZ_MODEL||'test-default',displayName:'测试默认模型',isDefault:true,supportedReasoningEfforts:[{reasoningEffort:'low',description:'测试'}],defaultReasoningEffort:'low'}],ask}});listener=app.app.listen(0,'127.0.0.1');await new Promise(resolve=>listener.once('listening',resolve));base='http://127.0.0.1:'+listener.address().port+'/api/';}};
}
test('AI 源文提取不依赖表头、题号或答案标记',async()=>{
 const b=new ExcelJS.Workbook(),sheet=b.addWorksheet('非标准排版');sheet.addRow(['练习材料','题目内容','备选项']);sheet.addRow(['第一题','哪个是偶数？','甲：3；乙：4']);const doc=await extractDocument({originalname:'非模板.xlsx',buffer:Buffer.from(await b.xlsx.writeBuffer())});assert.match(doc.text,/哪个是偶数/);assert.match(doc.text,/非标准排版/);
 const txt=await extractDocument({originalname:'题目.txt',buffer:Buffer.from(text)});assert.equal(txt.text,text);
});
test('长文本完整分块，末尾答案作为跨段上下文',()=>{
 const source=('资料正文\n'.repeat(3000))+text;const parts=chunkDocument(source);assert.equal(parts.map(p=>p.text).join(''),source);assert.ok(parts.length>1);assert.ok(parts[1].context.length>0);assert.ok(parts.every(p=>p.text.length<=7000));assert.match(answerContext(source),/第一题参考 B/);
});
test('原文答案需证据、AI 补全标记、禁止补全时保留缺答案题',()=>{
 const result=buildAiPreview([output],text);assert.equal(result.questions.length,2);assert.equal(result.questions[0].answerSource,'original');assert.equal(result.questions[1].answerSource,'ai');assert.equal(result.questions[1].needsReview,true);
 const noInfer=buildAiPreview([output],text,{inferAnswers:false});assert.equal(noInfer.candidates.length,2);assert.equal(noInfer.errors.length,1);assert.deepEqual(noInfer.candidates[1].answer,[]);
 const wrong=buildAiPreview([{questions:[{...original,sourceQuote:'原文没有的答案证据'}]}],text);assert.equal(wrong.questions[0].answerSource,'ai');assert.equal(wrong.questions[0].needsReview,true);
});
test('只合并真正重复题，不吞掉同题干不同选项的题目',()=>{
 const result=buildAiPreview([{questions:[original,original,{...original,options:[{id:'A',text:'6'},{id:'B',text:'7'}],answer:['A']}]}],text);assert.equal(result.questions.length,2);
 assert.throws(()=>parseImportOutput('{"questions":[],"complete":false}'),/未完整/);assert.throws(()=>parseImportOutput('不是 JSON'));
});
test('粘贴资料异步整理、预览编辑、明确确认后入库并保留答案来源',async t=>{
 let prompt;const s=await setup(t,async p=>{prompt=p;return JSON.stringify(output);});const token=s.admin.token;
 const job=await s.r('imports/ai',{token,body:{text,title:'智能试卷',inferAnswers:true}});assert.equal(job.status,202);assert.equal((await s.r('banks',{token})).data.length,0);
 await s.app.tickAiImport();const done=(await s.r('imports/ai/'+job.data.id,{token})).data;assert.equal(done.status,'done');assert.equal(done.preview.candidates.length,2);assert.match(prompt,/第一题参考 B/);
 const body={previewId:done.preview.id,title:'智能试卷',questions:done.preview.questions};assert.equal((await s.r('imports/commit',{token,body})).status,400);
 const commit=await s.r('imports/commit',{token,body:{...body,confirmAiAnswers:true}});assert.equal(commit.status,200);const bank=(await s.r('banks/'+commit.data.id,{token})).data;assert.equal(bank.questions[1].answerSource,'ai');
});
test('文件异步提取、暂停重试与导入任务用户隔离',async t=>{
 const s=await setup(t),token=s.admin.token;const form=new FormData();form.append('file',new Blob([text]),'非模板题目.txt');form.append('inferAnswers','true');const job=(await s.r('imports/ai',{token,body:form})).data;
 assert.equal(job.title,'非模板题目');await s.r('imports/ai/'+job.id,{token,body:{action:'cancel'}});await s.app.tickAiImport();assert.equal((await s.r('imports/ai/'+job.id,{token})).data.status,'cancelled');
 await s.r('users',{token,body:{username:'friend',password:'FriendPassword123'}});const friend=(await s.r('login',{body:{username:'friend',password:'FriendPassword123'}})).data;assert.equal((await s.r('imports/ai/'+job.id,{token:friend.token})).status,404);assert.equal((await s.r('imports/ai',{token:friend.token})).data.length,0);assert.equal((await s.r('imports/ai/'+job.id,{token:friend.token,body:{action:'retry'}})).status,404);
 await s.r('imports/ai/'+job.id,{token,body:{action:'retry'}});await s.app.tickAiImport();assert.equal((await s.r('imports/ai/'+job.id,{token})).data.status,'done');assert.equal((await readdir(path.join(s.dir,'import-files'))).length,1);const retained=s.app.db.prepare('SELECT file_path FROM import_jobs WHERE id=?').get(job.id).file_path;assert.equal(await readFile(retained,'utf8'),text);await s.app.cleanupAiImports();assert.equal(await readFile(retained,'utf8'),text);s.app.db.prepare('UPDATE import_jobs SET updated=? WHERE id=?').run(Date.now()-8*86400000,job.id);await s.app.cleanupAiImports();assert.equal((await readdir(path.join(s.dir,'import-files'))).length,0);assert.equal((await s.r('imports/ai/'+job.id,{token})).status,404);
});
test('分段失败后重试只处理未完成段，重启恢复进度',async t=>{
 let calls=0;const s=await setup(t,async()=>{calls++;if(calls===2)throw Error('临时断网');return JSON.stringify({questions:[original],complete:true});});const token=s.admin.token;
 const job=(await s.r('imports/ai',{token,body:{text:text+'\n补充说明\n'.repeat(1500),inferAnswers:true}})).data;
 await s.app.tickAiImport();let progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(progress.completed,1);assert.ok(progress.total>1);
 await s.app.tickAiImport();assert.equal((await s.r('imports/ai/'+job.id,{token})).data.status,'failed');
 await s.r('imports/ai/'+job.id,{token,body:{action:'retry'}});await s.restart();progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(progress.completed,1);
 await s.app.tickAiImport();progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(progress.completed,2);assert.equal(calls,3);
});
test('模型格式失败不生成题库，缺答案可人工补全并确认导入',async t=>{
 let bad=true;const s=await setup(t,async()=>bad?'坏输出':JSON.stringify({questions:[{...original,answer:[],answerSource:'missing',sourceQuote:''}],complete:true}));const token=s.admin.token;const job=(await s.r('imports/ai',{token,body:{text,inferAnswers:false}})).data;await s.app.tickAiImport();assert.equal((await s.r('imports/ai/'+job.id,{token})).data.status,'failed');assert.equal((await s.r('banks',{token})).data.length,0);bad=false;await s.r('imports/ai/'+job.id,{token,body:{action:'retry'}});await s.app.tickAiImport();const done=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(done.preview.errors.length,1);const q={...done.preview.candidates[0],answer:['B'],answerSource:'user',needsReview:false};delete q.validationError;const commit=await s.r('imports/commit',{token,body:{previewId:done.preview.id,title:'人工补全',questions:[q]}});assert.equal(commit.status,200);assert.equal((await s.r('banks/'+commit.data.id,{token})).data.questions[0].answerSource,'user');
});
test('超时自动缩小当前段，已完成结果保留且原文覆盖不变',async t=>{
 let calls=0;const s=await setup(t,async(p,selection,options)=>{assert.equal(options.timeout,600000);if(++calls===2)throw Object.assign(Error('解析超时'),{code:'AI_TIMEOUT'});return JSON.stringify({questions:[original],complete:true});});const token=s.admin.token,source=text+'\n补充说明\n'.repeat(1600);
 const job=(await s.r('imports/ai',{token,body:{text:source,inferAnswers:true}})).data;await s.app.tickAiImport();const before=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(before.completed,1);await s.app.tickAiImport();const after=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(after.status,'queued');assert.equal(after.completed,1);assert.ok(after.total>before.total);
 const saved=s.app.db.prepare('SELECT source,state FROM import_jobs WHERE id=?').get(job.id),state=JSON.parse(saved.state);assert.equal(state.chunks.map(r=>saved.source.slice(r.start,r.end)).join(''),source.trim());assert.equal(s.app.db.prepare('SELECT count(*) n FROM import_parts WHERE job_id=?').get(job.id).n,1);await s.restart();await s.app.tickAiImport();assert.equal((await s.r('imports/ai/'+job.id,{token})).data.completed,2);
});
test('模型声明不完整时自动缩段而非直接失败，不把部分结果当作完成',async t=>{let calls=0;const s=await setup(t,async()=>{if(++calls===1)return JSON.stringify({...output,complete:false});return JSON.stringify(output);}),token=s.admin.token;const job=(await s.r('imports/ai',{token,body:{text:text+'\n补充资料\n'.repeat(1500),inferAnswers:true}})).data;await s.app.tickAiImport();let progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(progress.status,'queued');assert.equal(progress.completed,0);assert.ok(progress.total>job.total);assert.equal(s.app.db.prepare('SELECT count(*) n FROM import_parts WHERE job_id=?').get(job.id).n,0);await s.app.tickAiImport();progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(progress.completed,1);});
test('小分段仍不完整会明确失败，不无限自动重试',async t=>{const s=await setup(t,async()=>'{"questions":[],"complete":false}'),token=s.admin.token;const job=(await s.r('imports/ai',{token,body:{text,inferAnswers:true}})).data;await s.app.tickAiImport();const progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.equal(progress.status,'failed');assert.match(progress.error,/较小分段仍未完整识别/);});
test('旧队列实操资料直接恢复为完整简答题预览，无需调用模型',async t=>{let calls=0;const s=await setup(t,async()=>{calls++;throw Error('不应调用模型');}),token=s.admin.token;const body='一、准备工作\n1、工具准备\n2、记录核对\n二、完成操作\n按原文步骤完成并记录。';const source='基本技能\n001 项目一\n'+body+'\n002 项目二\n'+body;const id='existing-procedure-job';s.app.db.prepare('INSERT INTO import_jobs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,s.admin.user.id,'原实操资料','queued',source,null,'实操.pdf',JSON.stringify({storageVersion:2,routingChecked:true,inferAnswers:true,next:0,chunks:[{start:0,end:source.length,contextStart:0}],questionCount:0,warnings:[]}),null,null,Date.now(),Date.now());await s.app.tickAiImport();const job=(await s.r('imports/ai/'+id,{token})).data;assert.equal(job.status,'done');assert.equal(job.preview.total,2);assert.ok(job.preview.candidates.every(q=>q.type==='essay'&&q.needsReview));assert.equal(calls,0);assert.equal((await s.r('banks',{token})).data.length,0);});

test('旧版已分段失败的必考评分表重新路由，保留缺图候选，不再调用AI重试碎片',async t=>{
 let calls=0;const s=await setup(t,async()=>{calls++;throw Error('不应调用AI');}),id='old-assessment-failed',source='某操作（必考，25分）\n1.准备要求\n工具准备\n2.操作程序\n按原文操作\n评分要素\n评分标准\n原文考核要求\n安全标识识别（抽考，25分）\n题号\n标识图片\n标识名称（请作答）\n分值\n1\n1';
 s.app.db.prepare('INSERT INTO import_jobs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,s.admin.user.id,'旧实操资料','failed',source,null,'评分表.docx',JSON.stringify({storageVersion:2,procedureChecked:true,routingChecked:true,inferAnswers:true,next:1,chunks:[{start:0,end:50,contextStart:0},{start:50,end:source.length,contextStart:0}],questionCount:1,warnings:[]}),null,'AI不完整',Date.now(),Date.now());
 s.app.db.prepare('INSERT INTO import_parts VALUES(?,?,?)').run(id,0,JSON.stringify({questions:[original],warnings:[]}));
 await s.r('imports/ai/'+id,{token:s.admin.token,body:{action:'retry'}});await s.app.tickAiImport();const j=(await s.r('imports/ai/'+id,{token:s.admin.token})).data;
 assert.equal(j.status,'done');assert.equal(j.importMode,'direct');assert.equal(j.preview.total,2);assert.equal(j.preview.questions.length,1);assert.equal(j.preview.errors.length,1);const repeated=await s.r('imports/ai/'+id,{token:s.admin.token,body:{action:'retry'}});assert.equal(repeated.status,200);assert.equal(repeated.data.status,'done');assert.equal(j.preview.candidates[0].answer[0],source.split('\n安全标识识别')[0].split('\n').slice(1).join('\n'));assert.equal(s.app.db.prepare('SELECT count(*) n FROM import_parts WHERE job_id=?').get(id).n,0);assert.equal(calls,0);assert.equal((await s.r('banks',{token:s.admin.token})).data.length,0);
});
