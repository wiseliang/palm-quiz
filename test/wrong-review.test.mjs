import test from 'node:test';import assert from 'node:assert/strict';
import {wrongReviewStates,wrongReviewHistory,wrongLearningQuestions} from '../web/learning.js';
const at=(id,correct,when,q='q')=>({id,question_id:q,bankId:'b',created:Date.parse(when),result:{correct}});
const first=at('bad',false,'2026-10-01T02:00:00Z'),one=at('ok1',true,'2026-10-01T03:00:00Z'),two=at('ok2',true,'2026-10-02T03:00:00Z');
test('错题答对一次保留，多次同日答对也不自动掌握，不同日期两次答对才掌握',()=>{
 const qs=[{id:'q'},{id:'never'}];assert.equal(wrongLearningQuestions(qs,[first,one]).length,1);
 assert.equal(wrongReviewStates([first,one,{...one,id:'same-day',created:one.created+5000}]).get('q').correctDays,1);
 assert.equal(wrongLearningQuestions(qs,[first,one,two]).length,0);
 assert.equal(wrongLearningQuestions(qs,[first,one,two],{},'mastered').length,1);
 assert.equal(wrongLearningQuestions(qs,[first,one,two],{},'all').length,1);
 assert.equal(wrongReviewStates([two]).size,0);
});
test('再次答错重置巩固天数，待自评记录不造成移出；日期统一按北京时间',()=>{
 const again=at('bad-again',false,'2026-10-03T02:00:00Z');const s=wrongReviewStates([two,first,one,again,at('pending',null,'2026-10-03T03:00:00Z')]).get('q');assert.equal(s.status,'pending');assert.equal(s.correctDays,0);
 const a=at('midnight1',true,'2026-10-01T15:59:00Z'),b=at('midnight2',true,'2026-10-01T16:01:00Z');assert.equal(wrongReviewStates([first,a,b]).get('q').status,'mastered');
});
test('手动掌握及放回待巩固独立于专项熟练，后续错答覆盖旧手动掌握',()=>{
 assert.equal(wrongReviewStates([first],{q:{level:'known',reviewed:first.created+1}}).get('q').status,'mastered');
 const reset={q:{level:'weak',reviewed:two.created+1}};assert.equal(wrongReviewStates([first,one,two],reset).get('q').status,'pending');
 const again=at('later-wrong',false,'2026-10-03T02:00:00Z');assert.equal(wrongReviewStates([first,again],{q:{level:'known',reviewed:first.created+1}}).get('q').status,'pending');
 assert.equal(wrongReviewStates([first],{'q:numbers':{level:'known',reviewed:first.created+1}}).get('q').status,'pending');
});
test('压缩历史与完整历史状态一致，合并离线重复ID及自评更新不重复计次',()=>{
 const rows=[first,one,{...one,id:'latest-same-day',created:one.created+1000},two];const history=wrongReviewHistory(rows);assert.equal(history.length,3);
 for(const ratings of [{},{q:{level:'weak',reviewed:one.created+500}},{q:{level:'known',reviewed:two.created+100}}]){
  const a=wrongReviewStates(rows,ratings).get('q'),b=wrongReviewStates([...history,...rows],ratings).get('q');assert.equal(a.status,b.status);assert.equal(a.correctDays,b.correctDays);
 }
 assert.equal(wrongReviewStates([first,{...first,result:{correct:true}}]).size,0);
});

import {mkdtemp,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {createApp} from '../server/index.mjs';
test('全量错题摘要不受最近20000条截断影响，手动状态幂等、按账号及题库权限隔离',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pq-wrong-state-')),s=createApp({dataDir:dir,worker:false,adminPassword:'WrongReview123!',ai:{close(){}}}),server=s.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(async()=>{await new Promise(r=>server.close(r));s.close();await rm(dir,{recursive:true,force:true});});
 const req=async(route,token,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json()};};
 const a=(await req('login',null,{username:'admin',password:'WrongReview123!'})).data,preview=(await req('imports/preview',a.token,{text:JSON.stringify([{type:'blank',question:'旧错题',answer:['对']},{type:'blank',question:'从未答错',answer:['对']}])})).data,b=(await req('imports/commit',a.token,{previewId:preview.id,title:'错题状态隔离库',shared:false,analysisMode:'none'})).data,qs=s.db.prepare('select id from questions where bank_id=? order by rowid').all(b.id),created=Date.now()-5*86400000;
 s.db.exec('BEGIN');try{const insert=s.db.prepare('insert into attempts values(?,?,?,?,?,?,NULL)');insert.run('historical-bad',a.user.id,qs[0].id,'["错"]',JSON.stringify({correct:false,score:0,method:'automatic'}),created);insert.run('historical-ok',a.user.id,qs[0].id,'["对"]',JSON.stringify({correct:true,score:1,method:'automatic'}),created+1000);for(let i=0;i<20000;i++)insert.run('noise-'+i,a.user.id,qs[1].id,'["对"]',JSON.stringify({correct:true,score:1,method:'automatic'}),created+2000+i);s.db.exec('COMMIT');}catch(e){s.db.exec('ROLLBACK');throw e;}
 let r=(await req('records',a.token)).data;assert.equal(r.attempts.length,20000);assert.ok(!r.attempts.some(x=>x.question_id===qs[0].id));assert.equal(wrongLearningQuestions([{id:qs[0].id}],r.wrongHistory,r.wrongRatings).length,1);
 const event={id:'wrong-manual-event-1',questionId:qs[0].id,specialty:'wrong',level:'known',concern:'',created:Date.now()};for(let i=0;i<2;i++)assert.equal((await req('banks/'+b.id+'/learning/ratings',a.token,{events:[event]})).status,200);assert.equal(s.db.prepare("select count(*) n from learning_events where id=?").get(event.id).n,1);
 r=(await req('records',a.token)).data;assert.equal(wrongReviewStates(r.wrongHistory,r.wrongRatings).get(qs[0].id).status,'mastered');assert.equal(s.db.prepare('select count(*) n from attempts').get().n,20002);
 await req('users',a.token,{username:'friend',password:'FriendReview123!'});const f=(await req('login',null,{username:'friend',password:'FriendReview123!'})).data;const fr=(await req('records',f.token)).data;assert.deepEqual(fr.wrongHistory,[]);assert.deepEqual(fr.wrongRatings,{});assert.equal((await req('banks/'+b.id+'/learning/ratings',f.token,{events:[{...event,id:'wrong-manual-event-2'}]})).status,404);
 await new Promise(r=>setTimeout(r,3));await req('attempts',a.token,{records:[{id:'new-bad-after-manual',questionId:qs[0].id,answer:['错'],created:Date.now()}]});r=(await req('records',a.token)).data;assert.equal(wrongReviewStates(r.wrongHistory,r.wrongRatings).get(qs[0].id).status,'pending');
});
