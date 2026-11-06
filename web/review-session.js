// Device-local review rounds contain references, never copies of question images.
export function validReviewRound(r){return !!r&&r.version===1&&typeof r.id==='string'&&['redo','recall'].includes(r.kind)&&Array.isArray(r.references)&&r.references.length>0&&r.references.every(x=>x&&typeof x.id==='string'&&typeof x.bankId==='string')&&Number.isFinite(r.updated);}
const revision=q=>JSON.stringify([q.type,q.question,q.options,q.answer]);
export function packReviewRound(p,previous={},now=Date.now()){
 previous??={};
 return {version:1,id:p.reviewRoundId,kind:p.mode==='learning'?'recall':'redo',title:p.title,specialty:p.specialty??'',scope:p.reviewScope??previous.scope??{},created:previous.id===p.reviewRoundId?previous.created:now,updated:now,completed:false,references:p.qs.map(q=>({id:q.id,bankId:q.bankId,revision:revision(q)})),questionId:p.qs[p.index]?.id,index:p.index,answers:JSON.parse(JSON.stringify(p.answers??{})),results:JSON.parse(JSON.stringify(p.results??{})),recordIds:{...p.recordIds},rated:{...p.reviewRated},revealed:!!p.revealed};
}
export function reviewRoundStats(r){
 const ids=(r?.references??[]).map(q=>q.id),recall=r?.kind==='recall';let correct=0,wrong=0,done=0,selfPending=0;const levels={weak:0,unsure:0,known:0};
 for(const id of ids){if(recall){const level=r.rated?.[id];if(['weak','unsure','known'].includes(level)){levels[level]++;done++;}}else{const result=r.results?.[id];if(result?.correct===true){correct++;done++;}else if(result?.correct===false){wrong++;done++;}else if(result?.correct===null)selfPending++;}}
 return {total:ids.length,done,remaining:ids.length-done,correct,wrong,selfPending,levels};
}
export function restoreReviewRound(r,questions,{unfinished=false}={}){
 const byId=new Map(questions.map(q=>[q.bankId+':'+q.id,q])),qs=[],missing=[],changed=[];
 for(const ref of r.references){const q=byId.get(ref.bankId+':'+ref.id);if(!q){missing.push(ref);continue;}qs.push(q);if(ref.revision!==revision(q))changed.push(q.id);}
 const keep=(obj={})=>Object.fromEntries(qs.filter(q=>!changed.includes(q.id)&&Object.prototype.hasOwnProperty.call(obj,q.id)).map(q=>[q.id,obj[q.id]]));
 let index=qs.findIndex(q=>q.id===r.questionId);if(index<0)index=Math.min(r.index??0,Math.max(0,qs.length-1));
 if(unfinished){const next=qs.findIndex(q=>r.kind==='recall'?(!r.rated?.[q.id]||changed.includes(q.id)):typeof r.results?.[q.id]?.correct!=='boolean'||changed.includes(q.id));if(next>=0)index=next;}
 return {missing,changed,practice:{reviewRoundId:r.id,reviewScope:r.scope,reviewRated:keep(r.rated),mode:r.kind==='recall'?'learning':undefined,title:r.title,specialty:r.specialty,wrongLearning:r.kind==='recall',wrongReview:r.kind==='redo',qs,index,answers:keep(r.answers),results:keep(r.results),recordIds:keep(r.recordIds),revealed:!!r.revealed&&qs[index]?.id===r.questionId&&!changed.includes(r.questionId)}};
}
// Recover only submissions already made in this round, using their original IDs.
export function recoverReviewAttempts(round,records,queue){
 const nextRecords=[...records],nextQueue=[...queue],ids=new Set(Object.values(round?.recordIds??{}));
 for(const row of round?.pendingAttempts??[]){if(!row||!ids.has(row.id)||typeof row.questionId!=='string'||!Array.isArray(row.answer)||!row.result||!Number.isFinite(row.created))continue;const i=nextRecords.findIndex(r=>r.id===row.id),j=nextQueue.findIndex(r=>r.id===row.id);if(i<0){nextRecords.push(row);if(j<0)nextQueue.push(row);}else if(JSON.stringify(nextRecords[i].result)!==JSON.stringify(row.result)){nextRecords[i]=row;if(j<0)nextQueue.push(row);else nextQueue[j]=row;}}
 return {records:nextRecords,queue:nextQueue};
}

export const questionRevision=q=>revision(q);
// Preserve input, but do not present an obsolete result as a new answer check.
export function restorePracticeDraft(draft,questions,score){
 const answers={},results={},recordIds={},changed=[];
 for(const q of questions){const answer=draft?.answers?.[q.id];if(answer)answers[q.id]=[...answer];const old=draft?.results?.[q.id],known=draft?.questionVersions?.[q.id];let stale=!!known&&known!==revision(q);
  if(!known&&old&&q.type!=='essay'&&score)stale=score(q,answer??[]).correct!==old.correct;
  if(answer&&['single','multiple','judge'].includes(q.type)&&answer.some(id=>!q.options?.some(o=>o.id===id))){stale=true;answers[q.id]=[];}
  if(stale){changed.push(q.id);continue;}if(old)results[q.id]=old;if(draft?.recordIds?.[q.id])recordIds[q.id]=draft.recordIds[q.id];
 }
 return {answers,results,recordIds,changed,questionVersions:Object.fromEntries(questions.map(q=>[q.id,revision(q)]))};
}
