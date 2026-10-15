// Shared, deterministic classification. No model call is needed to open a catalog.
export const UNTAGGED='__untagged__';
export const chapterOf=q=>String(q.chapter??'').trim()||'未分章';
export function pointsOf(q){return [...new Set([...(Array.isArray(q.knowledgePoints)?q.knowledgePoints:[]),...(Array.isArray(q.analysis?.knowledgePoints)?q.analysis.knowledgePoints:[])].filter(x=>typeof x==='string').map(x=>x.trim().slice(0,120)).filter(Boolean))];}
export const UNCATEGORIZED='__uncategorized__';
export function filterStudy(qs,{category='',chapter='',type='',point=''}={},taxonomy=null){const valid=new Set((taxonomy?.categories??[]).map(c=>c.id));return qs.filter(q=>(!category||(category===UNCATEGORIZED?!valid.has(taxonomy?.assignments?.[q.id]):taxonomy?.assignments?.[q.id]===category))&&(!chapter||chapterOf(q)===chapter)&&(!type||q.type===type)&&(!point||(point===UNTAGGED?!pointsOf(q).length:pointsOf(q).includes(point))));}
export function studyCatalog(qs){const chapters=new Map(),points=new Map();let untagged=0;for(const q of qs){const c=chapterOf(q);chapters.set(c,(chapters.get(c)??0)+1);const tags=pointsOf(q);if(!tags.length)untagged++;for(const p of tags)points.set(p,(points.get(p)??0)+1);}return {chapters:[...chapters].map(([name,count])=>({name,count})),points:[...points].map(([name,count])=>({name,count})),untagged,total:qs.length};}
