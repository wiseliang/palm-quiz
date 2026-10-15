import {previewRows} from './structured-import.mjs';
// Strong top-level markers only: do not confuse numbered operation steps with projects.
export function documentHeadings(text){return [...text.matchAll(/^[ \t]*(?:\d{3,5}[ \t]+[^\n]{2,100}|第[ \t]*\d+[ \t]*题[ \t]*[.、．:：]?[ \t]*[^\n]*)$/gm)].map(m=>m.index);}
export function semanticRanges(text,max=3000,overlap=900){
 const headings=documentHeadings(text);if(headings.length<2)return null;
 const boundaries=[0,...headings.filter(n=>n>0),text.length];const chunks=[];let start=0,end=0;
 for(let i=1;i<boundaries.length;i++){
  const next=boundaries[i];if(next-start>max&&end>start){chunks.push({start,end,contextStart:Math.max(0,start-overlap)});start=end;}
  end=next;
 }
 if(end>start)chunks.push({start,end,contextStart:Math.max(0,start-overlap)});return chunks;
}
// Convert explicit numbered skills + complete operating steps into reviewable essay cards.
// No new procedures or factual answers are generated.
export function recognizeProcedureDocument(source){
 const clean=source.replace(/\f/g,'').replace(/^[ \t]*【第\s*\d+\s*页】[ \t]*$/gm,'');
 const markers=[...clean.matchAll(/^[ \t]*(?:(\d{3,5})[ \t]+([^\n]{2,100})|((?:基本|专业|综合)技能))[ \t]*$/gm)];
 if(markers.filter(m=>m[1]).length<2||!markers.some(m=>m[3]))return null;
 const rows=[],warnings=[];let chapter='技能实操',lastNumber=null;
 for(let i=0;i<markers.length;i++){
  const m=markers[i];if(m[3]){chapter=m[3];lastNumber=null;continue;}
  const body=clean.slice(m.index+m[0].length,markers[i+1]?.index??clean.length).trim();
  const sections=[...body.matchAll(/^[ \t]*[一二三四五六七八九十百]+[.．、][^\n]+/gm)];
  const steps=[...body.matchAll(/^[ \t]*\d{1,2}[.．、][^\n]+/gm)];
  if(sections.length<2||steps.length<2||/(?:^|\n)\s*(?:参考|正确|标准)?答案\s*[:：]/.test(body))return null;
  const number=Number(m[1]);if(lastNumber!==null&&number>lastNumber+1)warnings.push(`“${chapter}”原文项目编号从 ${String(lastNumber).padStart(m[1].length,'0')} 跳到 ${m[1]}，未补造缺号内容，请对照原文核对。`);lastNumber=number;
  rows.push({type:'essay',question:m[2].trim(),options:[],answer:[body],chapter,explanation:'',answerSource:'original',needsReview:true,importNotes:[`原文项目编号 ${m[1]}；以项目标题作为简答题题干，完整操作步骤作为原文参考答案，请核对。`],sourceQuote:body.split('\n').slice(0,3).join('\n').slice(0,1000)});
 }
 if(!rows.length)return null;
 return previewRows(rows,['已按原文技能项目整理为简答题；步骤正文作为原文参考答案，未新增或改写操作要求。请核对题干、答案及原文编号。',...warnings],{kind:'procedure',projects:rows.length});
}
