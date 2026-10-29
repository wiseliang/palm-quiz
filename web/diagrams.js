export {renderQuestionImages} from './illustrations.js';
import {validateIllustration,illustrationSvg,validatePhotoRequest,visualGuide} from './illustrations.js';
import {renderMathText} from './math.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kinds=new Set(['box','decision','tank','valve','gauge','pump','filter']);
export function validateDiagram(value){
 if(value?.type==='illustration')return validateIllustration(value);
 if(!value||!['flow','structure'].includes(value.type)||!Array.isArray(value.nodes)||!value.nodes.length||value.nodes.length>12||!Array.isArray(value.edges)||value.edges.length>24)throw Error('示意图结构无效');
 const label=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('示意图标签无效');return s.trim();};
 const nodes=value.nodes.map(n=>({id:label(n.id,40),label:label(n.label,40),kind:kinds.has(n.kind)?n.kind:'box'})),ids=new Set(nodes.map(n=>n.id));if(ids.size!==nodes.length)throw Error('示意图编号重复');
 const edges=value.edges.map(e=>{if(!ids.has(e.from)||!ids.has(e.to)||e.from===e.to)throw Error('示意图连接无效');return{from:e.from,to:e.to,label:e.label?label(e.label,40):''};});
 return{...visualGuide(value),type:value.type,title:label(value.title,100),nodes,edges,caption:typeof value.caption==='string'?value.caption.slice(0,500):''};
}
export function splitIllustratedReply(raw){
 const text=String(raw??''),parts=[];const re=/```(diagram|photo)[ \t]*\r?\n/gi;let start=0,m,count=0;
 while((m=re.exec(text))){if(m.index>start)parts.push({type:'text',text:text.slice(start,m.index)});const end=text.indexOf('```',re.lastIndex);if(end<0){parts.push({type:'pending'});start=text.length;break;}
  const content=text.slice(re.lastIndex,end);try{if(++count>2||content.length>64000)throw Error('图片数量或大小过多');parts.push(m[1].toLowerCase()==='photo'?{type:'photo',photo:validatePhotoRequest(JSON.parse(content))}:{type:'diagram',diagram:validateDiagram(JSON.parse(content))});}catch{parts.push({type:'invalid'});}start=end+3;re.lastIndex=start;
 }
 if(start<text.length)parts.push({type:'text',text:text.slice(start)});return parts;
}
function lines(text,max=11){const output=[];for(const p of text.split('\n')){const chars=[...p];for(let i=0;i<chars.length;i+=max)output.push(chars.slice(i,i+max).join(''));}return output.slice(0,8);}
function textBlock(text,x,y,max=11){const wrapped=lines(text,max);return `<text x="${x}" y="${y-(wrapped.length-1)*10}" text-anchor="middle" font-size="16" fill="#46352a">${wrapped.map((s,i)=>`<tspan x="${x}" dy="${i?20:0}">${esc(s)}</tspan>`).join('')}</text>`;}
export function diagramSvg(input,identity='diagram'){
 if(input?.type==='illustration')return illustrationSvg(input,identity);
 const d=validateDiagram(input),prefix='dg-'+String(identity).replace(/[^a-z0-9_-]/gi,'').slice(0,100),positions=new Map();let width,height;
 if(d.type==='structure'){width=Math.max(480,d.nodes.length*210+60);height=290;d.nodes.forEach((n,i)=>positions.set(n.id,{x:130+i*210,y:110}));}
 else{
  const levels=new Map(d.nodes.map(n=>[n.id,0])),indegree=new Map(d.nodes.map(n=>[n.id,0]));for(const e of d.edges)indegree.set(e.to,indegree.get(e.to)+1);const queue=d.nodes.filter(n=>!indegree.get(n.id)).map(n=>n.id);let visited=0;
  while(queue.length){const id=queue.shift();visited++;for(const e of d.edges.filter(e=>e.from===id)){levels.set(e.to,Math.max(levels.get(e.to),levels.get(id)+1));indegree.set(e.to,indegree.get(e.to)-1);if(!indegree.get(e.to))queue.push(e.to);}}
  if(visited!==d.nodes.length)d.nodes.forEach((n,i)=>levels.set(n.id,i));
  const rows=new Map();for(const n of d.nodes){const level=levels.get(n.id);if(!rows.has(level))rows.set(level,[]);rows.get(level).push(n);}
  width=Math.max(420,...[...rows.values()].map(r=>r.length*205+30));height=(Math.max(...levels.values())+1)*160+40;
  for(const [level,nodes]of rows)nodes.forEach((n,i)=>positions.set(n.id,{x:width*(i+.5)/nodes.length,y:95+level*160}));
 }
 const nodeById=new Map(d.nodes.map(n=>[n.id,n]));const halfWidth=id=>['box','decision'].includes(nodeById.get(id).kind)?85:48;
 const edges=d.edges.map((e,i)=>{const a=positions.get(e.from),b=positions.get(e.to);let path,lx,ly;
  if(d.type==='structure'){const forward=b.x>a.x;if(Math.abs(b.x-a.x)<=215){const x1=a.x+(forward?halfWidth(e.from):-halfWidth(e.from)),x2=b.x-(forward?halfWidth(e.to)+6:-halfWidth(e.to)-6);path=`M ${x1} ${a.y} H ${x2}`;lx=(x1+x2)/2;ly=a.y-12;}else{const y=220+(i%3)*18;path=`M ${a.x} ${a.y+47} V ${y} H ${b.x} V ${b.y+52}`;lx=(a.x+b.x)/2;ly=y-9;}}
  else{const y1=a.y+44,y2=b.y-48;path=`M ${a.x} ${y1} V ${(y1+y2)/2} H ${b.x} V ${y2}`;lx=(a.x+b.x)/2;ly=(y1+y2)/2-10;}
  return `<path d="${path}" fill="none" stroke="#a37a5e" stroke-width="2.5" marker-end="url(#${prefix}-arrow)"/>${e.label?`<text x="${lx}" y="${ly}" text-anchor="middle" font-size="13" fill="#7a5c43" stroke="#f9f5ed" stroke-width="5" paint-order="stroke">${esc(e.label)}</text>`:''}`;
 }).join('');
 const nodes=d.nodes.map(n=>{const{x,y}=positions.get(n.id);let shape;
  if(n.kind==='valve')shape=`<path d="M ${x-42} ${y-27} L ${x+42} ${y+27} V ${y-27} L ${x-42} ${y+27} Z"/><path d="M ${x} ${y} V ${y-45} M ${x-24} ${y-45} H ${x+24}"/>`;
  else if(n.kind==='gauge')shape=`<circle cx="${x}" cy="${y}" r="35"/><path d="M ${x} ${y+35} V ${y+48} M ${x-22} ${y+48} H ${x+22} M ${x} ${y} l 18 -18"/><circle cx="${x}" cy="${y}" r="3" fill="#a36a4c"/>`;
  else if(n.kind==='tank')shape=`<rect x="${x-40}" y="${y-46}" width="80" height="92" rx="23"/><path d="M ${x-40} ${y-23} Q ${x} ${y-5} ${x+40} ${y-23}"/>`;
  else if(n.kind==='pump')shape=`<circle cx="${x}" cy="${y}" r="35"/><path d="M ${x-16} ${y-22} L ${x+24} ${y} L ${x-16} ${y+22} Z"/>`;
  else if(n.kind==='filter')shape=`<rect x="${x-37}" y="${y-37}" width="74" height="74" rx="5"/><path d="M ${x-30} ${y+30} L ${x+30} ${y-30} M ${x-16} ${y+30} L ${x+30} ${y-16} M ${x-30} ${y+16} L ${x+16} ${y-30}"/>`;
  else if(n.kind==='decision')shape=`<path d="M ${x} ${y-48} L ${x+83} ${y} L ${x} ${y+48} L ${x-83} ${y} Z"/>`;
  else shape=`<rect x="${x-85}" y="${y-44}" width="170" height="88" rx="14"/>`;
  const symbol=!['box','decision'].includes(n.kind);return `<g fill="#f4e9da" stroke="#a36a4c" stroke-width="2.4">${shape}</g>${textBlock(n.label,x,symbol?y+77:y+5,symbol?10:10)}`;
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${prefix}-title"><title id="${prefix}-title">${esc(d.title)}</title><defs><marker id="${prefix}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 Z" fill="#a37a5e"/></marker></defs>${edges}${nodes}</svg>`;
}
function renderVisualGuide(v){
 const linked=new Set((v.elements??[]).map(e=>e.partId).filter(Boolean));
 return `<div class="visual-reading-guide">${v.learningGoal?`<p><strong>本图对应考点：</strong>${esc(v.learningGoal)}</p>`:''}${v.legend?.length?`<ul class="diagram-legend" aria-label="图例">${v.legend.map(p=>`<li><span style="background:${esc(p.color)}"></span>${esc(p.label)}</li>`).join('')}</ul>`:''}${v.components?.length?`<section class="diagram-components"><strong>关键部件与作用</strong>${linked.size?'<p class="hint">点击部件可突出显示，再点一次恢复全图。</p>':''}${v.components.map(p=>`<div class="diagram-component">${linked.has(p.id)?`<button type="button" class="text-button" data-action="focus-diagram-part" data-part="${esc(p.id)}" aria-pressed="false">${esc(p.label)}</button>`:`<strong>${esc(p.label)}</strong>`}<p>${esc(p.role)}</p></div>`).join('')}</section>`:''}${v.readingSteps?.length?`<strong>按顺序看图</strong><ol>${v.readingSteps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`:''}${v.answerLink?`<p class="diagram-answer-link"><strong>对应题目答案：</strong>${esc(v.answerLink)}</p>`:''}${v.misconception?`<p><strong>容易看错：</strong>${esc(v.misconception)}</p>`:''}</div>`;
}
export function renderIllustratedReply(text,identity='diagram',complete=true,media=[]){
 let photoIndex=0;const hasTeachingDiagram=splitIllustratedReply(text).some(p=>p.type==='diagram');
 return splitIllustratedReply(text).map((part,i)=>part.type==='text'?`<span class="reply-text">${renderMathText(part.text,{complete})}</span>`:part.type==='photo'?renderPhotoCard(part.photo,media[photoIndex++],complete,hasTeachingDiagram):part.type==='diagram'?`<figure class="reply-diagram"><div class="diagram-heading"><strong>${esc(part.diagram.title)}</strong><button type="button" class="text-button" data-action="zoom-diagram">放大查看</button></div><div class="diagram-scroll ${part.diagram.type}">${diagramSvg(part.diagram,identity+'-'+i)}</div><figcaption>${renderVisualGuide(part.diagram)}${part.diagram.type==='illustration'?'AI生成示意图 · 非现场照片。 ':''}${esc(part.diagram.caption||'原理示意')}${part.diagram.type==='structure'?' · 可左右滑动':''}</figcaption><button type="button" class="text-button wide" data-action="explain-with-diagram" data-detail="true" data-topic="${esc(part.diagram.title)}">看不懂，拆开详细讲解</button></figure>`:`<p class="hint">${part.type==='pending'&&!complete?'示意图正在生成…':'示意图暂未完整生成，可继续追问重新绘制；文字说明已保留。'}</p>`).join('');
}

function renderPhotoCard(photo,job,complete,hasTeachingDiagram=false){const items=job?.items??[];return `<figure class="reply-photo"><div class="diagram-heading"><strong>${esc(photo.title)}</strong><span class="tag">${items.some(i=>i.referenceImageKind==='illustration')?'资料示意图':items.some(i=>i.sourceKind==='official-product')?'厂商产品参考':items.some(i=>i.referenceLevel==='related')?'相关类别参考':'外观参考图'}</span></div>${renderVisualGuide(photo)}${photo.caption?`<p class="hint">通用观察提示（未核验照片细节）：${esc(photo.caption)}</p>`:''}${items.map(item=>`<button type="button" class="photo-open" data-action="zoom-photo" data-media="${esc(job.id)}" data-image="${esc(item.id)}" aria-label="放大照片"><img alt="${esc(item.title)}" data-photo="${esc(job.id+':'+item.id)}"><span class="photo-load-state">照片加载中…</span></button><button type="button" class="text-button wide" data-action="reload-photo" data-photo-ref="${esc(job.id+':'+item.id)}" hidden>重新加载图片</button><figcaption><strong>${esc(item.title)}</strong><p>${esc(item.referenceNote||'设备或工具类别参考，帮助认识外形；具体结构可能不同。')}</p><p>${item.referenceImageKind==='illustration'?'来源资料中的示意图，非实拍。':'辅助认识外形；本题结构和原理结合教学示意图。'}</p>${item.broadened?`<p>${item.referenceLevel==='related'?'相关类别参考':'同类外观参考'}：${esc(item.referenceLabel||item.matchedQuery)}。请结合教学示意图理解本题考点。</p>`:''}<p>作者：${esc(item.author)} · ${esc(item.license)}</p><a href="${esc(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">查看原始来源</a> · <a href="${esc(item.licenseUrl)}" target="_blank" rel="noopener noreferrer">${item.sourceKind==='official-product'?'官方产品页与版权信息':'图片许可'}</a></figcaption>`).join('')}${!items.length?`<div class="photo-status">${job?.status==='failed'?esc((hasTeachingDiagram?'类别参考图暂未找到或加载失败，已提供本题教学示意图。 ':'' )+(job.error||'未找到合适的公开照片')):job?.status==='done'?'未找到合适的公开照片':complete&&!job?'本次未启动照片检索，请开启配图讲解并重新提问':'正在检索并加载公开照片，文字回答可先阅读。'}${job?.status==='failed'?`<button type="button" class="text-button" data-action="retry-photo" data-media="${esc(job.id)}">重试照片检索</button>`:''}</div>`:''}<button type="button" class="text-button wide" data-action="explain-with-diagram" data-topic="${esc(photo.title)}">按本题考点重新画图讲解</button></figure>`;}
