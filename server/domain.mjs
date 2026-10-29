import {normalizeQuestionImages} from '../web/illustrations.js';
import { randomUUID } from 'node:crypto';
export const types=['single','multiple','judge','blank','essay'];
export const typeLabels={single:'单选题',multiple:'多选题',judge:'判断题',blank:'填空题',essay:'简答题'};
const aliases={'单选':'single','单选题':'single','多选':'multiple','多选题':'multiple','判断':'judge','判断题':'judge','填空':'blank','填空题':'blank','简答':'essay','简答题':'essay'};
export function normalizeQuestion(raw,index=0){
 const type=aliases[raw.type]??raw.type??'single';
 const question=String(raw.question??raw['题干']??'').trim();
 let options=raw.options??'ABCDEFGHIJKL'.split('').map(id=>({id,text:String(raw[id]??'').trim()})).filter(o=>o.text);
 if(!Array.isArray(options))throw Error(`第 ${index+1} 题选项格式无效`);
 options=options.map((o,i)=>typeof o==='string'?{id:String.fromCharCode(65+i),text:o}:{id:String(o.id??o.optionId??String.fromCharCode(65+i)).toUpperCase(),text:String(o.text??'')});
 if(type==='judge')options=[{id:'T',text:'正确'},{id:'F',text:'错误'}];
 let answer=raw.answer??raw['答案']??'';
 if(type==='multiple'&&typeof answer==='string')answer=answer.toUpperCase().split(/[\s,，、;；|]+/).flatMap(s=>/^[A-Z]+$/.test(s)?s.split(''):[s]);
 else if(!Array.isArray(answer))answer=[String(answer)];
 answer=answer.map(s=>String(s).trim()).filter(Boolean);
 if(type==='judge')answer=answer.map(s=>['正确','对','是','true','T','A','√'].includes(s)?'T':['错误','错','否','false','F','B','×'].includes(s)?'F':s);
 if(['single','multiple'].includes(type))answer=answer.map(s=>s.toUpperCase());
 if(!types.includes(type)||question.length<2||question.length>12000)throw Error(`第 ${index+1} 题题型或题干无效`);
 if(!answer.length)throw Error(`第 ${index+1} 题缺少答案`);
 if(['single','multiple','judge'].includes(type)){
  if(options.length<2||options.length>12||options.some(o=>!o.text)||new Set(options.map(o=>o.id)).size!==options.length)throw Error(`第 ${index+1} 题选项无效`);
  if(answer.some(a=>!options.some(o=>o.id===a))||(type!=='multiple'&&answer.length!==1))throw Error(`第 ${index+1} 题答案与选项不匹配`);
 }
 return {id:raw.id??randomUUID(),type,question,options,answer,...(raw.images!==undefined?{images:normalizeQuestionImages(raw.images)}:{}),knowledgePoints:[...new Set((Array.isArray(raw.knowledgePoints)?raw.knowledgePoints:typeof raw.knowledgePoints==='string'?raw.knowledgePoints.split(/[，,;；\n]+/):[]).filter(x=>typeof x==='string').map(x=>x.trim().slice(0,120)).filter(Boolean))].slice(0,30),chapter:String(raw.chapter??raw['章节']??'默认章节').slice(0,100),explanation:String(raw.explanation??raw['解析']??''),answerSource:['original','ai','missing','user'].includes(raw.answerSource)?raw.answerSource:'original',needsReview:!!raw.needsReview,importNotes:Array.isArray(raw.importNotes)?raw.importNotes.map(String).slice(0,10):[],sourceQuote:String(raw.sourceQuote??'').slice(0,1200)};
}
export function validateAnswer(q,answer){
 if(!Array.isArray(answer)||answer.length>Math.max(100,q.answer.length)||answer.some(v=>typeof v!=='string'||v.length>12000)||JSON.stringify(answer).length>20000)throw Error('答案必须是长度受限的文字数组');
 if(['single','multiple','judge'].includes(q.type)&&(answer.some(v=>!q.options.some(o=>o.id===v))||new Set(answer).size!==answer.length||(q.type!=='multiple'&&answer.length>1)))throw Error('答案与题目选项不匹配');
 return answer;
}
export function grade(q,answer,selfScore){
 const a=Array.isArray(answer)?answer.map(String):[String(answer??'')];
 if(q.type==='essay'){
  if(selfScore!==undefined&&![0,0.5,1].includes(selfScore))throw Error('自评分数无效');
  return {correct:selfScore===undefined?null:selfScore===1,score:selfScore??null,method:selfScore===undefined?'pending':'self'};
 }
 const clean=s=>s.trim().replace(/\s+/g,' ').toLocaleLowerCase();
 const expected=q.answer.map(clean),actual=a.map(clean);
 const correct=q.type==='blank'?expected.length===actual.length&&expected.every((s,i)=>s===actual[i]):new Set(expected).size===new Set(actual).size&&expected.every(s=>actual.includes(s));
 return {correct,score:correct?1:0,method:'automatic'};
}
export function parseText(text){
 try{const j=JSON.parse(text);return Array.isArray(j)?j:j.questions??[j];}catch{}
 const lines=text.replace(/\r/g,'').split('\n');const out=[];let q;
 for(const source of lines){const line=source.trim();if(!line)continue;
  let m=line.match(/^(?:\d+[.、．)）]|【(?:单选|多选|判断|填空|简答)题?】)\s*(.*)/);
  if(m){if(q)out.push(q);let t=line.match(/【(单选|多选|判断|填空|简答)题?】/);q={question:m[1],type:aliases[t?.[1]]??'single',options:[],answer:''};continue;}
  if(!q)continue;
  m=line.match(/^([A-L])[.、．)）:]\s*(.+)/i);if(m){q.options.push({id:m[1].toUpperCase(),text:m[2]});continue;}
  m=line.match(/^(?:参考)?答案\s*[:：]\s*(.*)/);if(m){q.answer=m[1];if(q.type==='single'&&/^[A-L]{2,}$/.test(m[1]))q.type='multiple';continue;}
  m=line.match(/^解析\s*[:：]\s*(.*)/);if(m){q.explanation=m[1];continue;}
  m=line.match(/^题型\s*[:：]\s*(.*)/);if(m){q.type=aliases[m[1]]??m[1];continue;}
  m=line.match(/^章节\s*[:：]\s*(.*)/);if(m){q.chapter=m[1];continue;}
  if(q.explanation)q.explanation+='\n'+line;else q.question+='\n'+line;
 }
 if(q)out.push(q);return out;
}
