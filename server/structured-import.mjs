import {randomUUID} from 'node:crypto';
import {normalizeQuestion} from './domain.mjs';
import {IMPORT_LIMITS} from './import-limits.mjs';
const aliases={question:['题干','题目','题目内容','试题内容','试题','问题','问题内容','question','stem'],type:['题型','试题类型','题目类型','类型','type'],answer:['答案','正确答案','标准答案','参考答案','answer','correctanswer'],explanation:['解析','答案解析','试题解析','题目解析','参考解析','解答','explanation','analysis'],chapter:['章节','章节名称','所属章节','分类','知识点','chapter','category'],options:['选项','备选项','全部选项','options']};
const typeMap={'单项选择题':'single','单项选择':'single','单选':'single','单选题':'single','多项选择题':'multiple','多项选择':'multiple','多选':'multiple','多选题':'multiple','判断':'judge','判断题':'judge','是非题':'judge','填空':'blank','填空题':'blank','问答题':'essay','论述题':'essay','简答':'essay','简答题':'essay','single':'single','multiple':'multiple','judge':'judge','blank':'blank','essay':'essay'};
const clean=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g,'').replace(/[\s*：:]/g,'');
export function headerKey(value){const s=clean(value);for(const [key,names]of Object.entries(aliases))if(names.includes(s))return key;const m=s.match(/^(?:选项|备选项|option)?([a-l])(?:选项)?[.、)]?$/);return m?m[1].toUpperCase():null;}
function headerOf(row){const columns=row.map(headerKey);if(!columns.includes('question')||!columns.some(x=>['answer','type','options','A','B'].includes(x)))return null;return columns;}
export function parseOptions(value){
 if(Array.isArray(value))return value;
 const text=String(value??'').normalize('NFKC');const re=/(?:^|[\n\r;；|]|\s+)(?:\(([A-L])\)|([A-L])[.、:、)])\s*/gi;const matches=[...text.matchAll(re)];
 if(!matches.length)return [];return matches.map((m,i)=>({id:(m[1]??m[2]).toUpperCase(),text:text.slice(m.index+m[0].length,matches[i+1]?.index??text.length).trim()}));
}
function prepare(raw){
 const q={...raw,question:String(raw.question??'').trim(),explanation:String(raw.explanation??''),answerSource:['original','ai','missing','user'].includes(raw.answerSource)?raw.answerSource:'original'};
 q.options=Array.isArray(raw.options)?raw.options:parseOptions(raw.options);
 if(!q.options.length)q.options='ABCDEFGHIJKL'.split('').filter(id=>String(raw[id]??'').trim()).map(id=>({id,text:String(raw[id]).trim()}));
 const explicit=String(raw.type??'').trim();q.type=typeMap[explicit]??(explicit||null);
 let answer=raw.answer??'';const answerText=Array.isArray(answer)?answer.join(''):String(answer).trim();
 if(!q.type){if(q.options.length>=2)q.type=/^[A-L](?:[\s,，、;；|]*[A-L])+$/.test(answerText.toUpperCase())?'multiple':'single';else if(/^(正确|错误|对|错|是|否|true|false|[TF√×])$/i.test(answerText))q.type='judge';else if(/[_＿]{2,}|[（(]\s*[)）]/.test(q.question))q.type='blank';else q.type='essay';q.needsReview=true;q.importNotes=['题型由现有选项及答案推断，请核对。'];}
 if(q.type==='judge'){
  const existing=q.options.find(o=>o.id===answerText.toUpperCase());if(existing)answer=existing.text;
  if(typeof answer==='string'){const v=answer.trim().toLowerCase();answer=['正确','对','是','true','t','√','1','a'].includes(v)?'T':['错误','错','否','false','f','×','0','b'].includes(v)?'F':answer;}
 }else if(q.type==='blank'&&typeof answer==='string'&&answer.includes('|'))answer=answer.split('|').map(s=>s.trim());
 else if(['single','multiple'].includes(q.type)&&typeof answer==='string'){
  answer=answer.trim().normalize('NFKC').replace(/^(?:正确|参考|标准)?答案\s*[:：]\s*/,'');
  const exact=q.options.find(o=>o.text.trim()===answer);if(exact)answer=exact.id;
 }
 q.answer=Array.isArray(answer)?answer:[String(answer).trim()].filter(Boolean);if(q.type==='multiple'&&q.answer.length===1)q.answer=q.answer[0].toUpperCase().split(/[\s,，、;；|]+/).flatMap(s=>/^[A-L]+$/.test(s)?s.split(''):[s]);
 if(!q.answer.length){q.answerSource='missing';q.needsReview=true;}
 return q;
}
export function previewRows(raw,warnings=[],recognition={}){
 if(raw.length>IMPORT_LIMITS.maxQuestions)throw Error(`单次最多导入 ${IMPORT_LIMITS.maxQuestions} 题`);
 const questions=[],errors=[],candidates=[];
 for(let i=0;i<raw.length;i++){
  const sourceRow=raw[i].sourceRow,sourceSheet=raw[i].sourceSheet;const r=prepare(raw[i]);
  try{const q={...normalizeQuestion(r,i),...(sourceRow?{sourceRow,sourceSheet}: {})};questions.push(q);candidates.push(q);}catch(e){const candidate={...r,id:randomUUID(),validationError:e.message};errors.push({row:sourceRow??i+1,sheet:sourceSheet,error:e.message,raw:candidate});candidates.push(candidate);}
 }
 return {questions,errors,candidates,warnings,total:candidates.length,mode:'direct',reviewCount:candidates.filter(q=>q.needsReview||q.validationError).length,recognition:{method:'local',...recognition}};
}
export function recognizeTables(tables){
 const raw=[],warnings=[],sheets=[];let found=false;
 for(const table of tables){let headers=null,headerRow=0,skipped=0,rows=0;const mappings=[];
  for(let i=0;i<table.rows.length;i++){
   const row=table.rows[i].map(v=>String(v??''));if(!row.some(s=>s.trim()))continue;
   const detected=headerOf(row);if(detected){headers=detected;headerRow=i+1;found=true;mappings.push({row:headerRow,columns:headers.map((field,index)=>field?{column:index+1,label:row[index],field}:null).filter(Boolean)});continue;}
   if(!headers){skipped++;continue;}
   const q={chapter:table.name,sourceSheet:table.name,sourceRow:i+1};headers.forEach((h,j)=>{if(h)q[h]=row[j]??'';});
   if(!String(q.question??'').trim()){if(row.some(v=>v.trim()))warnings.push(`工作表“${table.name}”第 ${i+1} 行没有题干，未作为题目导入。`);continue;}
   raw.push(q);rows++;if(raw.length>IMPORT_LIMITS.maxQuestions)throw Error(`单次最多导入 ${IMPORT_LIMITS.maxQuestions} 题`);
  }
  if(!headers&&skipped)warnings.push(`工作表“${table.name}”未识别到题目表头（${skipped} 个非空行），请检查是否有未导入的题目。`);
  sheets.push({name:table.name,headerRow,rows,mappings});
 }
 if(!found||!raw.length)return null;
 return previewRows(raw,warnings,{sheets});
}
// Recover previously queued XLSX jobs from the preserved, line-broken table text.
// Only unambiguous fixed-width records are accepted; never send these records to AI.
export function recognizeExtractedTables(text){
 const tables=[];let table=null,headers=null,buffer='';
 const flush=()=>{if(!buffer)return true;const cells=buffer.split(' | ');if(!headers||cells.length!==headers.length)return false;table.rows.push(cells);buffer='';return true;};
 for(const line of text.split('\n')){
  const name=line.match(/^【工作表：(.*)】$/);if(name){if(!flush())return null;table={name:name[1],rows:[]};tables.push(table);headers=null;continue;}
  if(!table)continue;
  const values=line.split(' | '),detected=headerOf(values);
  if(detected){if(!flush())return null;headers=detected;table.rows.push(values);continue;}
  if(!headers){table.rows.push([line]);continue;}
  const typeColumn=headers.indexOf('type'),questionColumn=headers.indexOf('question');
  const startsRow=values.length===headers.length||(typeColumn>=0&&values.length>typeColumn&&typeMap[String(values[typeColumn]).trim()]&&values[questionColumn]?.trim());
  if(buffer&&startsRow&&!flush())return null;
  buffer+=(buffer?'\n':'')+line;if(buffer.split(' | ').length>headers.length)return null;
 }
 if(!flush())return null;return recognizeTables(tables);
}
export function parseCsv(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if(c==='\n'&&!quoted){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}if(quoted)throw Error('CSV 引号未闭合，请检查文件');if(cell||row.length){row.push(cell);rows.push(row);}return rows;}
