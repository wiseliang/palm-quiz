import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {createApp} from '../server/index.mjs';import {Codex} from '../server/codex.mjs';
const defaultModel=process.env.QUIZ_MODEL||'test-default';
const catalog=[{model:defaultModel,displayName:'默认模型',isDefault:true,defaultReasoningEffort:'low',supportedReasoningEfforts:[{reasoningEffort:'low',description:'轻量'},{reasoningEffort:'medium',description:'标准'}]}, {model:'test-deep',displayName:'深度模型',defaultReasoningEffort:'high',supportedReasoningEfforts:[{reasoningEffort:'high',description:'深入'},{reasoningEffort:'max',description:'最高'}]}];
const choice={model:'test-deep',reasoningEffort:'max'};
const source='练习题：哪个是偶数？A.3 B.4\n答案：B';
const imported={questions:[{type:'single',question:'哪个是偶数？',options:['3','4'],answer:['B'],answerSource:'original',sourceQuote:'答案：B'}],complete:true};
async function setup(t){
 const dir=await mkdtemp(path.join(os.tmpdir(),'pq-settings-')),calls=[];let models=structuredClone(catalog);let instance;const ai={listModels:async()=>models,ask:async(prompt,selection)=>{calls.push({prompt,selection});if(prompt.includes('从资料整理题库'))return JSON.stringify(imported);return JSON.stringify({answer:['B'],explanation:'这是测试解析，4能够被2整除。',knowledgePoints:[]});}};
 instance=createApp({dataDir:dir,ai,worker:false,adminPassword:'TestPassword123!'});let server=instance.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));let base='http://127.0.0.1:'+server.address().port+'/api/';
 const r=async(route,{token,body,method=body?'POST':'GET'}={})=>{let headers=token?{Authorization:'Bearer '+token}:{};if(body)headers['Content-Type']='application/json';const res=await fetch(base+route,{method,headers,body:body?JSON.stringify(body):undefined});return{status:res.status,data:await res.json()};};
 const admin=(await r('login',{body:{username:'admin',password:'TestPassword123!'}})).data;
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));instance.close();await rm(dir,{recursive:true,force:true});});
 return {r,admin,calls,get app(){return instance;},setModels:m=>models=m,restart:async()=>{await new Promise(resolve=>server.close(resolve));instance.close();instance=createApp({dataDir:dir,ai,worker:false});server=instance.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base='http://127.0.0.1:'+server.address().port+'/api/';}};
}
test('模型与推理设置需登录，用户独立保存且重启后保留',async t=>{
 const s=await setup(t),token=s.admin.token;assert.equal((await s.r('ai/models')).status,401);assert.equal((await s.r('ai/settings')).status,401);assert.equal((await s.r('ai/models',{token})).data.models.length,2);
 assert.equal((await s.r('ai/settings',{token,method:'PUT',body:choice})).status,200);await s.r('users',{token,body:{username:'friend',password:'FriendPassword123'}});const friend=(await s.r('login',{body:{username:'friend',password:'FriendPassword123'}})).data;
 assert.equal((await s.r('ai/settings',{token:friend.token})).data.model,null);await s.r('ai/settings',{token:friend.token,method:'PUT',body:{model:defaultModel,reasoningEffort:'low',userId:s.admin.user.id}});assert.equal((await s.r('ai/settings',{token})).data.model,'test-deep');await s.restart();assert.equal((await s.r('ai/settings',{token})).data.reasoningEffort,'max');
});
test('拒绝不可用模型及不支持的推理强度，允许恢复服务器默认',async t=>{
 const s=await setup(t),token=s.admin.token;assert.equal((await s.r('ai/settings',{token,method:'PUT',body:{model:'不存在'}})).status,400);assert.equal((await s.r('ai/settings',{token,method:'PUT',body:{model:'test-deep',reasoningEffort:'low'}})).status,400);assert.equal((await s.r('ai/settings',{token,method:'PUT',body:{model:null,reasoningEffort:'high'}})).status,400);await s.r('ai/settings',{token,method:'PUT',body:choice});const reset=await s.r('ai/settings',{token,method:'PUT',body:{model:null,reasoningEffort:null}});assert.equal(reset.status,200);assert.equal(reset.data.model,null);
 const c=(await s.r('chats',{token,body:{}})).data;await s.r('chats/'+c.id+'/messages',{token,body:{text:'什么是偶数？'}});assert.equal(s.calls.at(-1).selection.model,defaultModel);assert.equal(s.calls.at(-1).selection.reasoningEffort,'low');
});
test('个人模型真正传入对话、题库批量解析和辅助评分',async t=>{
 const s=await setup(t),token=s.admin.token;await s.r('ai/settings',{token,method:'PUT',body:choice});const c=(await s.r('chats',{token,body:{}})).data;const answer=await s.r('chats/'+c.id+'/messages',{token,body:{text:'解释偶数'}});assert.equal(answer.status,200);assert.deepEqual(s.calls.at(-1).selection,choice);
 const job=(await s.r('imports/ai',{token,body:{text:source,inferAnswers:true}})).data;await s.app.tickAiImport();const preview=(await s.r('imports/ai/'+job.id,{token})).data.preview;
 const commit=await s.r('imports/commit',{token,body:{previewId:preview.id,title:'模型测试',questions:[...preview.questions,{type:'essay',question:'说明偶数的定义',answer:['能被2整除的整数']}],confirmAiAnswers:true}});assert.equal(commit.status,200);
 await s.app.tick();assert.deepEqual(s.calls.at(-1).selection,choice);const qs=(await s.r('banks/'+commit.data.id,{token})).data.questions;assert.deepEqual(qs[0].analysis.aiSelection,choice);
 const grade=await s.r('questions/'+qs[1].id+'/grade',{token,body:{answer:'可以被2整除的整数'}});assert.equal(grade.status,200);assert.deepEqual(s.calls.at(-1).selection,choice);
});
test('AI 导入锁定创建时配置，修改默认或重启不改变在途任务',async t=>{
 const s=await setup(t),token=s.admin.token;await s.r('ai/settings',{token,method:'PUT',body:choice});const job=(await s.r('imports/ai',{token,body:{text:source+'\n补充说明\n'.repeat(1600),inferAnswers:true}})).data;assert.deepEqual(job.aiSelection,choice);
 await s.r('ai/settings',{token,method:'PUT',body:{model:defaultModel,reasoningEffort:'medium'}});await s.app.tickAiImport();assert.deepEqual(s.calls.at(-1).selection,choice);await s.restart();await s.app.tickAiImport();assert.deepEqual(s.calls.at(-1).selection,choice);const progress=(await s.r('imports/ai/'+job.id,{token})).data;assert.deepEqual(progress.aiSelection,choice);
});
test('已选模型被移出目录时明确报错，不偷偷改用其他模型',async t=>{
 const s=await setup(t),token=s.admin.token;await s.r('ai/settings',{token,method:'PUT',body:choice});s.setModels([catalog[0]]);const c=(await s.r('chats',{token,body:{}})).data;const answer=await s.r('chats/'+c.id+'/messages',{token,body:{text:'请回答'}});assert.notEqual(answer.status,200);assert.match(answer.data.error,/模型/);assert.equal(s.calls.length,0);assert.equal((await s.r('ai/settings',{token})).data.model,'test-deep');
});
test('Codex 协议携带 model 和 effort，目录分页、隐藏过滤与缓存有效',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pq-protocol-'));t.after(()=>rm(dir,{recursive:true,force:true}));const ai=new Codex({cwd:dir});ai.ready=async()=>{};const calls=[];ai.rpc=async(method,params)=>{calls.push({method,params});if(method==='model/list')return params.cursor?{data:[{...catalog[1],id:'b'},{model:'hidden',hidden:true}],nextCursor:null}:{data:[{...catalog[0],id:'a'}],nextCursor:'page2'};if(method==='thread/start')return {thread:{id:'test-thread'}};if(method==='turn/start'){queueMicrotask(()=>{ai.emit('event',{method:'item/completed',params:{threadId:'test-thread',item:{type:'agentMessage',text:'测试成功'}}});ai.emit('event',{method:'turn/completed',params:{threadId:'test-thread',turn:{status:'completed'}}});});return{turn:{id:'turn1'}};}return{};};
 const models=await ai.listModels();assert.equal(models.length,2);assert.equal(calls.filter(c=>c.method==='model/list').length,2);await ai.listModels();assert.equal(calls.filter(c=>c.method==='model/list').length,2);assert.equal(await ai.ask('测试',choice),'测试成功');const start=calls.find(c=>c.method==='thread/start'),turn=calls.find(c=>c.method==='turn/start');assert.equal(start.params.model,'test-deep');assert.equal(start.params.config.model_reasoning_effort,'max');assert.equal(turn.params.model,'test-deep');assert.equal(turn.params.effort,'max');
});
test('解析超时中止模型任务并清理监听，专用时限可覆盖默认',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pq-timeout-'));t.after(()=>rm(dir,{recursive:true,force:true}));const ai=new Codex({cwd:dir,timeout:5}),calls=[];ai.ready=async()=>{};
 ai.rpc=async(method,params)=>{calls.push({method,params});if(method==='thread/start')return{thread:{id:'thr'}};if(method==='turn/start')return{turn:{id:'turn'}};return{};};
 await assert.rejects(ai.ask('test',{}, {timeout:25}),e=>e.code==='AI_TIMEOUT');assert.deepEqual(calls.find(c=>c.method==='turn/interrupt').params,{threadId:'thr',turnId:'turn'});assert.equal(ai.listenerCount('event'),0);assert.equal(ai.listenerCount('offline'),0);
 ai.rpc=async method=>{if(method==='thread/start')return{thread:{id:'thr'}};if(method==='turn/start'){setTimeout(()=>{ai.emit('event',{method:'item/completed',params:{threadId:'thr',item:{type:'agentMessage',text:'完成'}}});ai.emit('event',{method:'turn/completed',params:{threadId:'thr',turn:{status:'completed'}}});},20);return{turn:{id:'ok'}};}return{};};assert.equal(await ai.ask('test',{}, {timeout:100}),'完成');
});
