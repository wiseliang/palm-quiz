import test from 'node:test';import assert from 'node:assert/strict';
import {selectExamQuestions} from '../server/exam-plan.mjs';
const qs=['single','multiple','judge','blank','essay'].flatMap(type=>Array.from({length:30},(_,i)=>({id:type+i,type})));
test('按题型精确抽取、不重复、不混入未选择题型，允许只考判断',()=>{
 for(const typeCounts of [{single:15,judge:20},{single:2,multiple:3,judge:4,blank:1,essay:1},{judge:10}]){const ids=selectExamQuestions(qs,{typeCounts});assert.equal(new Set(ids).size,ids.length);for(const type of ['single','multiple','judge','blank','essay'])assert.equal(ids.filter(id=>qs.find(q=>q.id===id).type===type).length,typeCounts[type]??0);}
});
test('无效数量、总量、题型或题量不足均拒绝，不能静默减题',()=>{
 for(const typeCounts of [{},{single:31},{single:-1},{single:1.5},{single:'2'},{single:null},{single:121},{single:30,multiple:30,judge:30,blank:30,essay:1},{unknown:2},[],null])assert.throws(()=>selectExamQuestions(qs,{typeCounts}));
 assert.throws(()=>selectExamQuestions(qs,{typeCounts:{single:31}}),/单选题仅有30题/);
 assert.throws(()=>selectExamQuestions([],{typeCounts:{judge:1}}),/判断题仅有0题/);
 assert.equal(selectExamQuestions(qs,{typeCounts:{single:30,multiple:30,judge:30,blank:30}}).length,120);
});
test('旧版客户端只传总题量仍可组卷',()=>{assert.equal(selectExamQuestions(qs,{count:20}).length,20);assert.throws(()=>selectExamQuestions([],{count:20}),/题库为空/);});

test('120题上限包含单一题型及旧版总量请求，121题拒绝',()=>{const pool=Array.from({length:150},(_,i)=>({id:'s'+i,type:'single'}));assert.equal(selectExamQuestions(pool,{typeCounts:{single:120}}).length,120);assert.equal(selectExamQuestions(pool,{count:120}).length,120);assert.throws(()=>selectExamQuestions(pool,{typeCounts:{single:121}}));});
