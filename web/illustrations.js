export function visualGuide(v){
 const text=(s,max)=>typeof s==='string'?s.slice(0,max):'';
 const components=(Array.isArray(v.components)?v.components:[]).slice(0,12).map(p=>{if(!p||!/^[-a-zA-Z0-9_]{1,40}$/.test(p.id)||typeof p.label!=='string'||!p.label.trim()||typeof p.role!=='string'||!p.role.trim())throw Error('部件说明无效');return{id:p.id,label:p.label.slice(0,60),role:p.role.slice(0,500)};});
 if(new Set(components.map(p=>p.id)).size!==components.length)throw Error('部件编号重复');
 const legend=(Array.isArray(v.legend)?v.legend:[]).slice(0,8).map(p=>{if(!p||typeof p.label!=='string')throw Error('图例无效');return{color:color(p.color),label:p.label.slice(0,100)};});
 return{learningGoal:text(v.learningGoal,240),readingSteps:Array.isArray(v.readingSteps)?v.readingSteps.filter(s=>typeof s==='string').slice(0,8).map(s=>s.slice(0,500)):[],components,legend,answerLink:text(v.answerLink,1000),misconception:text(v.misconception,600)};
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const color=v=>{if(v==='none'||/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v))return v;throw Error('示意图颜色无效');};
const num=(v,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('示意图坐标或尺寸无效');return v;};
export function validateIllustration(v){
 if(!v||v.type!=='illustration'||typeof v.title!=='string'||!v.title.trim()||v.title.length>100||!Array.isArray(v.elements)||!v.elements.length||v.elements.length>140)throw Error('示意图结构无效');
 const width=num(v.width??1000,300,1600),height=num(v.height??700,240,1200),xy=n=>num(n,0,1600),size=n=>num(n,0,1600);
 const guide=visualGuide(v);const elements=v.elements.map(input=>{const e=input&&{...input,kind:input.kind??input.type};if(!e||!['rect','ellipse','circle','line','path','polygon','text'].includes(e.kind))throw Error('示意图元素无效');const o={kind:e.kind};if(e.partId!==undefined){if(!guide.components.some(p=>p.id===e.partId))throw Error('图中部件未定义');o.partId=e.partId;}if(['line','path'].includes(e.kind)){o.arrow=e.arrow===true;o.dashed=e.dashed===true;}
  if(e.kind==='text'){if(typeof e.text!=='string'||!e.text.trim()||e.text.length>100)throw Error('图中文字无效');return{...o,x:xy(e.x),y:xy(e.y),text:e.text,size:num(e.size??24,16,40),anchor:['start','middle','end'].includes(e.anchor)?e.anchor:'start',fill:color(e.fill??'#302d29')};}
  o.fill=color(e.fill??(['line','path'].includes(e.kind)?'none':'#f4e9da'));o.stroke=color(e.stroke??'#806249');o.strokeWidth=num(e.strokeWidth??3,.5,80);
  if(e.kind==='rect')Object.assign(o,{x:xy(e.x),y:xy(e.y),width:size(e.width),height:size(e.height),rx:num(e.rx??0,0,80)});
  if(e.kind==='circle')Object.assign(o,{cx:xy(e.cx),cy:xy(e.cy),r:size(e.r)});
  if(e.kind==='ellipse')Object.assign(o,{cx:xy(e.cx),cy:xy(e.cy),rx:size(e.rx),ry:size(e.ry)});
  if(e.kind==='line')Object.assign(o,{x1:xy(e.x1),y1:xy(e.y1),x2:xy(e.x2),y2:xy(e.y2),arrow:e.arrow===true});
  if(e.kind==='polygon'){if(!Array.isArray(e.points)||e.points.length<3||e.points.length>30)throw Error('多边形无效');o.points=e.points.map(p=>{if(!Array.isArray(p)||p.length!==2)throw Error('多边形坐标无效');return [xy(p[0]),xy(p[1])];});}
  if(e.kind==='path'){if(typeof e.d!=='string'||e.d.length>2600||!/^[Mm][\d\s.,+\-MmLlHhVvCcSsQqTtAaZzEe]*$/.test(e.d)||!e.d.match(/[MmLlHhVvCcSsQqTtAaZz]/))throw Error('路径无效');const ns=e.d.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/gi)??[];if(ns.length>500||ns.some(n=>!Number.isFinite(Number(n))||Math.abs(Number(n))>3000))throw Error('路径坐标超限');o.d=e.d;}
  return o;
 });return{...guide,type:'illustration',title:v.title.trim(),width,height,elements,caption:String(v.caption??'AI 生成的简化教学示意图，非现场实拍。').slice(0,500)};
}
export function illustrationSvg(value,identity='scene'){
 const d=validateIllustration(value),id='il-'+String(identity).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,90);
 const arrowColors=[...new Set(d.elements.filter(e=>e.arrow).map(e=>e.stroke))];
 const arrowId=c=>id+'-arrow-'+arrowColors.indexOf(c);
 const defs=arrowColors.map(c=>`<marker id="${arrowId(c)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 Z" fill="${c}"/></marker>`).join('');
 const element=e=>{
  if(e.kind==='text'){const lines=e.text.split('\n');return `<text x="${e.x}" y="${e.y}" text-anchor="${e.anchor}" font-size="${e.size}" font-family="sans-serif" fill="${e.fill}" stroke="#fffefa" stroke-width="3" paint-order="stroke">${lines.map((line,i)=>`<tspan x="${e.x}" dy="${i?e.size*1.4:0}">${esc(line)}</tspan>`).join('')}</text>`;}
  const style=`fill="${e.fill}" stroke="${e.stroke}" stroke-width="${e.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${e.dashed?' stroke-dasharray="9 7"':''}${e.arrow?` marker-end="url(#${arrowId(e.stroke)})"`:''}`;
  if(e.kind==='rect')return `<rect x="${e.x}" y="${e.y}" width="${e.width}" height="${e.height}" rx="${e.rx}" ${style}/>`;
  if(e.kind==='circle')return `<circle cx="${e.cx}" cy="${e.cy}" r="${e.r}" ${style}/>`;
  if(e.kind==='ellipse')return `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" ${style}/>`;
  if(e.kind==='line')return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" ${style}/>`;
  if(e.kind==='polygon')return `<polygon points="${e.points.map(p=>p.join(',')).join(' ')}" ${style}/>`;
  return `<path d="${e.d}" ${style}/>`;
 };
 const content=d.elements.map(e=>`<g${e.partId?` data-component="${esc(e.partId)}"`:''}>${element(e)}</g>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.width} ${d.height}" role="img" aria-labelledby="${id}-title"><title id="${id}-title">${esc(d.title)} · AI生成示意图</title><defs>${defs}</defs><rect width="${d.width}" height="${d.height}" fill="#fffefa"/>${content}</svg>`;
}
export function validatePhotoRequest(v){if(!v||typeof v.query!=='string'||!v.query.trim()||v.query.length>140||/[\u0000-\u001f]/.test(v.query))throw Error('照片检索主题无效');return{...visualGuide(v),purpose:['exterior','internal','process','comparison'].includes(v.purpose)?v.purpose:'exterior',query:v.query.trim(),title:typeof v.title==='string'?v.title.slice(0,100):'现场/实物参考照片',caption:typeof v.caption==='string'?v.caption.slice(0,300):''};}
export function photoRequests(text){const out=[];let seen=0;for(const m of String(text).matchAll(/```(diagram|photo)[ \t]*\r?\n([\s\S]*?)```/gi)){if(++seen>2)break;try{if(m[1].toLowerCase()!=='photo'||m[2].length>2000)continue;out.push(validatePhotoRequest(JSON.parse(m[2])));}catch{}}return out;}

// Original question pictures are embedded in the offline bank. No remote URLs,
// SVG/HTML or filesystem paths are accepted from imported documents/JSON.
export function normalizeQuestionImages(value){
 if(value===undefined||value===null)return[];
 if(!Array.isArray(value)||value.length>6)throw Error('每道题最多6张原题图片');let total=0;
 return value.map((item,i)=>{
  const src=typeof item==='string'?item:item?.src,alt=typeof item==='object'?String(item.alt??'原题图片'): '原题图片';
  if(typeof src!=='string'||src.length>2800000||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src))throw Error('原题图片必须是受限大小的PNG/JPEG/WebP图片');
  let data;try{data=atob(src.slice(src.indexOf(',')+1));}catch{throw Error('原题图片编码无效');}total+=data.length;
  if(data.length>2*1024*1024||total>6*1024*1024)throw Error('原题图片过大，请压缩后导入');
  const kind=src.slice(11,src.indexOf(';'));
  if(!(kind==='png'&&data.startsWith('\x89PNG\r\n\x1a\n')||kind==='jpeg'&&data.charCodeAt(0)===255&&data.charCodeAt(1)===216&&data.charCodeAt(2)===255||kind==='webp'&&data.startsWith('RIFF')&&data.slice(8,12)==='WEBP'))throw Error('原题图片内容与格式不符');
  return{src,alt:alt.slice(0,160)||'原题图片'};
 });
}
export function renderQuestionImages(q){
 let images;try{images=normalizeQuestionImages(q.images);}catch{return'<p class="hint error">原题图片无效，请重新导入核对。</p>';}
 return images.length?`<div class="question-images">${images.map((p,i)=>`<figure><button type="button" data-action="zoom-question-image" aria-label="放大原题图片"><img src="${esc(p.src)}" alt="${esc(p.alt)}" decoding="async"></button><figcaption>原题图片${images.length>1?' '+(i+1):''} · 点击放大</figcaption></figure>`).join('')}</div>`:'';
}
