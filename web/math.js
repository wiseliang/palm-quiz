import katex from './vendor/katex/katex.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const greek={α:'alpha',β:'beta',γ:'gamma',δ:'delta',ε:'epsilon',θ:'theta',λ:'lambda',μ:'mu',µ:'mu',ν:'nu',π:'pi',ρ:'rho',σ:'sigma',τ:'tau',φ:'phi',ϕ:'varphi',ω:'omega',Δ:'Delta',Σ:'sum',Ω:'Omega',Φ:'Phi',Π:'Pi',η:'eta',κ:'kappa',ψ:'psi',ζ:'zeta',Γ:'Gamma',Λ:'Lambda',Θ:'Theta',ξ:'xi'};
const supers='⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻',subs='₀₁₂₃₄₅₆₇₈₉₊₋',normal='0123456789+-';
const units=new Set(['Pa','kPa','MPa','GPa','kg','mol','mm','cm','km','Hz','kJ','kW','mL','mA','kV']);
const isId=s=>/^[A-Za-zΑ-ωµ]/u.test(s);
function identifier(v){const m=v.match(/^([A-Za-zΑ-ωµ]+)([\u4e00-\u9fff]+)$/u);if(m)return identifier(m[1])+'_{\\text{'+m[2]+'}}';if(units.has(v))return '\\mathrm{'+v+'}';return v.replace(/[α-ωΑ-Ωµϕ]/gu,c=>greek[c]?'\\'+greek[c]+' ':c);}
function lex(text,start){const out=[];let p=start;while(p<Math.min(text.length,start+220)&&out.length<80){const begin=p;while(text[p]===' ')p++;const space=p>begin,s=text.slice(p);let m,type,v;
 if((m=s.match(/^(?:\d+(?:\.\d+)?|\.\d+)/))){type='atom';v=m[0];}
 else if((m=s.match(/^[A-Za-zΑ-ωµ]+(?:(?:饱和|空气|绝对|额定|总|水|气|标|工|入|出|前|后|内|外|初|末|表))?/u))){type='atom';v=m[0];if(v.length>12)break;if(space&&out.length&&isId(v)&&v.length>1&&!units.has(v)&&!['sin','cos','tan','log','ln','sqrt'].includes(v))break;}
 else if((m=s.match(/^(?:℃|℉|°C|°F)/))){type='atom';v='{}^{\\circ}\\mathrm{'+(['℃','°C'].includes(m[0])?'C':'F')+'}';}
 else if((m=s.match(/^(?:常量|常数)/))){type='atom';v='\\text{'+m[0]+'}';}
 else if((m=s.match(/^[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/u))){type='sup';v=[...m[0]].map(c=>normal[supers.indexOf(c)]).join('');}
 else if((m=s.match(/^[₀₁₂₃₄₅₆₇₈₉₊₋]+/u))){type='sub';v=[...m[0]].map(c=>normal[subs.indexOf(c)]).join('');}
 else if((m=s.match(/^[=≈≠≤≥<>+−\-*×·÷/^_()（）\[\]√±%]/u))){type='op';v=m[0].replace('（','(').replace('）',')').replace('−','-');}
 else break;
 out.push({type,v,start:p,end:p+m[0].length,raw:m[0]});p+=m[0].length;
 }return out;}
// Precedence-aware conversion: x/(y+z) is one denominator; a/b/c stays left associative.
export function plainFormulaAt(text,start=0){
 const tokens=lex(text,start);if(!tokens.length)return null;let pos=0;
 const peek=()=>tokens[pos]?.v,consume=()=>tokens[pos++],wrap=x=>x.group?x.inner:x.tex;
 function atom(script=false){let t=consume();if(!t)throw Error();let node;
  if(['+','-','±'].includes(t.v))node={tex:(t.v==='±'?'\\pm ':t.v)+atom().tex};
  else if(t.v==='√'||t.v==='sqrt')node={tex:'\\sqrt{'+wrap(atom())+'}'};
  else if(t.v==='('||t.v==='['){const close=t.v==='('?')':']',inside=relation();if(peek()!==close)throw Error();consume();node={tex:'\\left'+t.v+inside.tex+'\\right'+close,group:true,inner:inside.tex};}
  else if(t.type==='atom')node={tex:isId(t.v)?identifier(t.v):t.v};else throw Error();
  while(!script&&tokens[pos]&&(tokens[pos].type==='sup'||tokens[pos].type==='sub'||peek()==='^'||peek()==='_')){const op=consume();const value=['sup','sub'].includes(op.type)?op.v:wrap(atom(true));node={tex:node.tex+(op.type==='sub'||op.v==='_'?'_':'^')+'{'+value+'}'};}
  if(peek()==='%'){consume();node={tex:node.tex+'\\%'};}return node;
 }
 const begins=t=>t&&(t.type==='atom'||['(','[','√'].includes(t.v));
 function product(){let node=atom();while(tokens[pos]){const op=peek();if(['*','×','·','/','÷'].includes(op)){consume();const right=atom();node={tex:op==='/'||op==='÷'?'\\frac{'+wrap(node)+'}{'+wrap(right)+'}':node.tex+'\\cdot '+right.tex};}else if(begins(tokens[pos])){node={tex:node.tex+' '+atom().tex};}else break;}return node;}
 function sum(){let node=product();while(['+','-','±'].includes(peek())){const op=consume().v;node={tex:node.tex+(op==='±'?'\\pm ':op)+product().tex};}return node;}
 function relation(){let node=sum();while(['=','≈','≠','≤','≥','<','>'].includes(peek())){const op=consume().v;node={tex:node.tex+({'≈':'\\approx ','≠':'\\ne ','≤':'\\le ','≥':'\\ge '}[op]??op)+sum().tex};}return node;}
 try{const result=relation(),used=tokens.slice(0,pos),source=text.slice(start,used.at(-1).end);if(!/[=≈≠≤≥<>×÷/^_²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉√]/u.test(source))return null;if(source.length>180)return null;
 if(!/[=≈≠≤≥<>_^²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉√]/u.test(source)&&source.includes('/')&&!/^[A-Za-zΑ-ωµ0-9.²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉]+(?:\s*\/\s*[A-Za-zΑ-ωµ0-9.²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉]+)+$/u.test(source))return null;
 return {source,tex:result.tex,end:used.at(-1).end,display:false,kind:'plain'};
 }catch{return null;}
}
function escapedAt(text,i){let n=0;for(let j=i-1;j>=0&&text[j]==='\\';j--)n++;return n%2===1;}
export function splitMathText(value,{complete=true}={}){
 const text=String(value??''),parts=[];let p=0,plain='';const flush=()=>{if(plain){parts.push({kind:'text',source:plain});plain='';}};
 while(p<text.length){const rest=text.slice(p);let m;
 if((m=rest.match(/^https?:\/\/[^\s<>]+/))||(m=rest.match(/^\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/))){plain+=m[0];p+=m[0].length;continue;}
 if(rest.startsWith('```')){const end=text.indexOf('```',p+3);if(end>=0){const chunk=text.slice(p,end+3),math=chunk.match(/^```(?:math|latex|tex)\s*\n([\s\S]*?)```$/i);flush();parts.push(math?{kind:'tex',source:chunk,tex:math[1].trim(),display:true}:{kind:'text',source:chunk});p=end+3;continue;}plain+=rest;break;}
 const delimiter=rest.startsWith('$$')?'$$':rest.startsWith('\\[')?'\\[':rest.startsWith('\\(')?'\\(':rest[0]==='$'&&!escapedAt(text,p)?'$':null;
 if(delimiter){const close=delimiter==='\\['?'\\]':delimiter==='\\('?'\\)':delimiter;let end=text.indexOf(close,p+delimiter.length);while(end>=0&&escapedAt(text,end))end=text.indexOf(close,end+close.length);
  if(end>=0){const content=text.slice(p+delimiter.length,end);if(delimiter==='$'&&/^\d+\s+[A-Za-z]{2,}/.test(content)){plain+=delimiter;p+=delimiter.length;continue;}flush();parts.push({kind:'tex',source:text.slice(p,end+close.length),tex:content.trim(),display:delimiter==='$$'||delimiter==='\\['});p=end+close.length;continue;}
  if(delimiter!=='$'||/[=\\^_]/.test(rest.slice(1))){flush();parts.push({kind:complete?'invalid':'pending',source:rest,error:'公式定界符未闭合'});p=text.length;break;}
 }
 if(/^\\(?:frac|dfrac|tfrac|sqrt|sum|int|rho|alpha|beta|Delta|theta|pi|sigma|mu|lambda|mathrm|text)\b/.test(rest)){let end=p,depth=0;while(end<Math.min(text.length,p+2000)){const c=text[end];if(c==='{')depth++;if(c==='}')depth--;if(depth<0)break;if(!depth&&(c==='\n'||/[，。；：！？]/.test(c)||(/[\u4e00-\u9fff]/.test(c))))break;end++;}if(end>p&&depth===0){flush();parts.push({kind:'tex',source:text.slice(p,end),tex:text.slice(p,end).trim(),display:false});p=end;continue;}}
 if(rest[0]==='`'){const end=text.indexOf('`',p+1);if(end>=0){const raw=text.slice(p+1,end),formula=plainFormulaAt(raw);flush();parts.push(formula&&formula.end===raw.length?{...formula,source:text.slice(p,end+1)}:{kind:'text',source:text.slice(p,end+1)});p=end+1;continue;}}
 if(/[A-Za-zΑ-ωµ0-9(√]/u.test(rest[0])&&!/[A-Za-zΑ-ωµ0-9_.]/u.test(text[p-1]??'')){const formula=plainFormulaAt(text,p);if(formula){flush();parts.push(formula);p=formula.end;continue;}}
 plain+=text[p++];
 }flush();return parts;
}
const cache=new Map();
export function renderFormula(tex,display=false){if(tex.length>6000)throw Error('公式过长');if(/\\(?:href|url|includegraphics|html[A-Za-z]*)\b/.test(tex))throw Error('公式包含不支持的外部资源或HTML命令');const input=!display&&/\\(?:frac|dfrac|tfrac|sqrt)\b/.test(tex)?'\\displaystyle '+tex:tex;return katex.renderToString(input,{displayMode:display,output:'htmlAndMathml',throwOnError:true,trust:false,strict:'ignore',maxExpand:500,maxSize:12});}
export function renderMathText(text,options={}){return splitMathText(text,options).map(part=>{if(part.kind==='text')return esc(part.source);if(part.kind==='pending')return '<span class="math-pending" role="status">公式正在生成…</span>';if(part.kind==='invalid')return '<span class="math-error" title="'+esc(part.error)+'">'+esc(part.source)+'</span>';
 try{const key=(part.display?'b':'i')+part.tex;let result=cache.get(key);if(!result){result=renderFormula(part.tex,part.display);if(cache.size>=500)cache.delete(cache.keys().next().value);cache.set(key,result);}return '<span class="math-expression '+(part.display?'math-block':'math-inline')+'" data-math-source="'+esc(part.tex)+'" aria-label="'+esc(part.source)+'">'+result+'</span>';}catch{return '<span class="math-error" title="公式格式有误，已保留原文">'+esc(part.source)+'</span>';}
 }).join('');}
