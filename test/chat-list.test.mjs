import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {createApp} from '../server/index.mjs';import {normalizeQuestion} from '../server/domain.mjs';import {listChats} from '../server/chat-list.mjs';
test('最近对话显示原题、来源和独立提问；兼容旧会话并阻止越权题目泄露',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pq-chat-list-')),s=createApp({dataDir:dir,worker:false,adminPassword:'ChatListTest123!',ai:{listModels:async()=>[],ask:async()=>''}});t.after(async()=>{s.close();await rm(dir,{recursive:true,force:true});});const db=s.db,user=db.prepare('SELECT id FROM users LIMIT 1').get().id;
 db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run('friend','朋友','unused','user',Date.now());db.prepare('INSERT INTO banks VALUES(?,?,?,?,?)').run('b',user,'仪表题库',1,Date.now());
 const q=normalizeQuestion({id:'q',type:'essay',question:'说明压力表的用途与读数注意事项。',answer:['观察压力'],chapter:'第一章'});db.prepare('INSERT INTO questions(id,bank_id,data) VALUES(?,?,?)').run(q.id,'b',JSON.stringify(q));
 for(const [id,owner,qid] of [['old',user,'q'],['general',user,null],['empty',user,null],['friend-chat','friend','q']])db.prepare('INSERT INTO chats VALUES(?,?,?,?,?)').run(id,owner,qid,Date.now(),qid?'题目追问':'学习答疑');
 db.prepare('INSERT INTO messages VALUES(?,?,?,?,?)').run('m','general','user','为什么读数需要保持视线垂直？',Date.now());
 let rows=listChats(db,user);assert.equal(rows.find(c=>c.id==='old').title,q.question);assert.equal(rows.find(c=>c.id==='old').subtitle,'仪表题库 · 第一章');assert.equal(rows.find(c=>c.id==='general').title,'为什么读数需要保持视线垂直？');assert.equal(rows.find(c=>c.id==='empty').title,'学习答疑');assert.equal(rows.some(c=>c.id==='friend-chat'),false);
 db.prepare('INSERT INTO chats VALUES(?,?,?,?,?)').run('lesson',user,null,Date.now(),'章节讲解');db.prepare('INSERT INTO study_chats VALUES(?,?,?,?,?,?)').run('lesson','b',JSON.stringify({chapter:'第一章',point:'压力'}),'fingerprint',Date.now(),JSON.stringify({title:'压力'}));rows=listChats(db,user);assert.equal(rows.find(c=>c.id==='lesson').title,'章节讲解 · 压力');assert.equal(rows.find(c=>c.id==='lesson').subtitle,'仪表题库 · 第一章');
 db.prepare('UPDATE banks SET shared=0 WHERE id=?').run('b');assert.equal(listChats(db,'friend').length,0);
 db.prepare('UPDATE questions SET data=? WHERE id=?').run(JSON.stringify({...q,question:'修改后的题目'}),'q');assert.equal(listChats(db,user).find(c=>c.id==='old').title,'修改后的题目');db.prepare('DELETE FROM questions WHERE id=?').run('q');assert.equal(listChats(db,user).find(c=>c.id==='old').title,'原题已删除');
});
