export function compareAttempts(a,b){return (a.created-b.created)||(String(a.id??'')>String(b.id??'')?1:String(a.id??'')<String(b.id??'')?-1:0);}
// Shared learning-method rules and source-grounded cards, also used offline.
export const LEARNING_POLICY=2;
export const METHOD_NAMES={memory:'背诵记忆',understand:'理解原理',apply:'计算与应用'};
export const SPECIALTIES={numbers:'数字专项',...METHOD_NAMES};
export const LEVEL_NAMES={weak:'不会',unsure:'模糊',known:'熟练'};
export const TRAIT_NAMES={comparison:'易混对比',procedure:'操作步骤',formula:'公式'};
export function answerText(q){return(q.answer??[]).map(a=>q.options?.find(o=>o.id===a)?.text??({T:'正确',F:'错误'}[a]??a)).join('；');}
// Preserve the complete quantity: boundaries, both range ends, unit and calendar date.
const number=String.raw`[+−-]?\d+(?:\.\d+)?(?:[eE][+−-]?\d+|\s*[×x*]\s*10(?:\s*\^\s*\{?[+−-]?\d+\}?|[+−-]\d+)|\s*\^\s*\{?[+−-]?\d+\}?)?(?:\s*\/\s*\d+(?:\.\d+)?)?(?:\s*±\s*\d+(?:\.\d+)?)?`;
const unit=String.raw`(?:mmHg|Nm³|Nm3|mbar|bar|MΩ|kΩ|Ω|mA|mV|μm|dB|GB|MB|KB|Ah|kWh|N\s*[·.]\s*m|MPa|kPa|Pa|mPa|℃|°C|%VOL|%|％|mm|cm|km|m³|m3|m²|m2|mL|ml|L/min|m/s|kW|MW|kV|Hz|ppm|kg|mg|mol|吨|毫米|厘米|米|千克|公斤|摄氏度|度|°|分钟|小时|秒|天|年|个月|季度|周|月|日|倍|次|个|种|项|条|级|人|具|盘|圈|类|处|位|万元|元|伏|安|瓦|升|L|V|A|W|N|K|J|h|min|s|t|g|m|D)(?:/(?:min|h|s|d|m³|m3|m²|m2|kg))?(?:[²³]|\^[23])?(?=$|[^A-Za-z]|[xX]\d)`;
const numericPattern=()=>new RegExp(String.raw`[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+级|第(?:[一二三四]|[1-4])季度|(?<![第\d.])(?:\d{4}年)?\d{1,2}月\d{1,2}[日号]|(?<![第\d.])(?:(?:小于或等于|大于或等于|不超过|不少于|不低于|不高于|小于|大于|至多|至少|多于|少于|[<>≤≥≈±])\s*)?(?:\(${number}\)|${number})\s*(?:${unit}\s*[～~—至–-]\s*${number}\s*${unit}|[～~—至–-]\s*${number}\s*${unit}|${unit})(?:\s*(?:以上|以下|以内|以外))?|(?<![第一二三四五六七八九十百两])[一二三四五六七八九十百两]+(?:大类|个|种|项|条|级|倍|次|小时|分钟|天|年|个月|人|具|盘|圈|类|处|位)|每(?:日|天|周|月|季度|年)|半圈|(?:示数|读数|压力|电流)(?:为|等于)零`,'gi');
// A prohibited upper/lower bound is a normal parameter question, not an incorrect option.
export function negativeStatement(q){return q.type==='judge'&&q.answer?.includes('F')||['single','multiple'].includes(q.type)&&/不正确|错误的|错误的是|不符合|不属于|不应(?!长时间超过|超过|大于|小于|高于|低于)/.test(q.question??'');}
const bareMathPattern=()=>/(?<![\d.])[+−-]?\d+(?:\.\d+)?(?:[eE][+−-]?\d+)?/g;
const bareNumber=/^[+−-]?\d+(?:\.\d+)?(?:[eE][+−-]?\d+)?$/;
const bareQuantity=/^[+−-]?\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?|\s*[～~—至–-]\s*[+−-]?\d+(?:\.\d+)?)$/;
function numericSource(text){return String(text).replace(/(?:[A-Za-z]{1,8}[\/-]?)?\b[A-Za-z]{1,8}[-/]?\d+(?:[.−—-]\d+)*[A-Za-z\d]*/g,m=>/^(?:[km]?g\/)?(?:Nm3|m3|m2)$/.test(m)?m:' '.repeat(m.length)).replace(/第(?:\d+|[一二三四五六七八九十百]+)[条章节题]/g,m=>' '.repeat(m.length));}
export function numericFacts(q){if(negativeStatement(q))return [];const answer=answerText(q),stem=String(q.question??''),out=[];const add=source=>{for(const m of numericSource(source).matchAll(numericPattern())){const raw=source.slice(m.index,m.index+m[0].length).trim();if(!out.some(x=>x.raw===raw))out.push({raw,context:source.slice(Math.max(0,m.index-45),m.index+m[0].length+45)});}};add(answer);if(!out.length&&/[=＝]/.test(answer))for(const m of answer.matchAll(bareMathPattern()))out.push({raw:m[0],context:answer});if(/^[a-zA-Z]\s*\/\s*\d+$/.test(answer.trim())||/^\d+(?:[∶:]\d+)+$/.test(answer.trim()))out.push({raw:answer.trim(),context:stem});if(!out.length&&(bareNumber.test(answer.trim())||bareQuantity.test(answer.trim())))out.push({raw:answer.trim(),context:stem});if(!out.length&&(q.type==='blank'||[...stem.matchAll(/[（(]\s*[）)]/g)].length>=2)){const parts=answer.split(/[；;,，]/).map(x=>x.trim()).filter(Boolean);if(parts.length&&parts.every(x=>bareNumber.test(x)||bareQuantity.test(x)))for(const raw of parts)out.push({raw,context:stem});}if(!out.length&&/^[一二三四五六七八九十]+$/.test(answer.trim())&&/吊装|分级|作业.*级/.test(stem))out.push({raw:answer.trim(),context:stem});if(!out.length&&q.type==='multiple'){for(const a of q.answer??[]){const text=q.options?.find(o=>o.id===a)?.text??a;if(bareNumber.test(text.trim()))out.push({raw:text.trim(),context:stem});}}if(out.length||q.type==='judge'&&q.answer?.includes('T')||isCalculationTask(stem))add(stem);return out.slice(0,16);}
export function isCalculationTask(stem){return /某人用电压表.*误选.*量程/.test(stem)||/(?:[\d.]\s*(?:℃|K|mL|m³\/s|MPa)).*(?:等于|又可表示为)|(?:长\s*\d+.*管道.*容积)|(?:标有.*[VW].*则此时)|(?:示数为零.*故障)|(?:\d+(?:\.\d+)?mm.*(?:插入|插人).*间隙)/.test(stem)||/(?:判断|选出|哪些|哪个|下列).*?(?:偶数|奇数|倍数|约数|质数|合数)/.test(stem)||/(?:计算|求出|求解|算出|换算|代入|求.*(?:结果|值|面积|体积))/.test(String(stem).replace(/计算机|计算器|计算公式|计算方法|计算原理|计算功能|正确计算|换算关系|换算公式/g,''))&&/多少|求|结果|为[（(]|=[（(]|算出|计算.*(?:两倍|倍数|面积|体积|之和|差值|压力变化)|已知|换算.*(?:为|成)\s*\d/.test(stem);}
export function requiresLearningReview(q){return !answerText(q).trim()||q.needsReview===true||q.analysis?.disputed===true;}
export function classifyLearning(q){const stem=String(q.question??''),a=answerText(q),text=stem+' '+a,facts=numericFacts(q),calculation=isCalculationTask(stem),principle=/为什么|为何|原理|机理|如何影响|原因|解释.*(?:关系|过程)/.test(stem),procedure=/步骤|操作顺序|先后顺序|操作程序|操作过程/.test(text),comparison=/区别|比较|不同|区分|异同/.test(stem);const primary=calculation?'apply':principle?'understand':'memory';return{primary,methods:[primary],numericKind:facts.length?(calculation?'given':'parameter'):'none',tags:[...(comparison?['comparison']:[]),...(procedure?['procedure']:[]),...(/[=＝]|公式|定律/.test(text)?['formula']:[])],reason:'尚未完成逐题语义审核；以下仅为候选学习方式，不计入已审核专项。',confidence:0,source:'rule',status:'pending',policyVersion:LEARNING_POLICY,needsReview:requiresLearningReview(q)};}
export function normalizeLearning(value,q){if(!value||!METHOD_NAMES[value.primary])throw Error('主要学习方式无效');const methods=[...new Set([value.primary,...(Array.isArray(value.methods)?value.methods:[])])];if(methods.some(x=>!METHOD_NAMES[x])||methods.length>3)throw Error('学习方式无效');if(!['none','parameter','given'].includes(value.numericKind))throw Error('数字类型无效');const tags=[...new Set(value.tags??[])];if(tags.some(x=>!TRAIT_NAMES[x])||tags.length>3)throw Error('辅助标签无效');if(typeof value.reason!=='string'||!value.reason.trim()||value.reason.length>500)throw Error('请填写500字以内的分类理由');return{status:'ready',policyVersion:LEARNING_POLICY,primary:value.primary,methods,numericKind:numericFacts(q).length?value.numericKind:'none',tags,reason:value.reason.trim(),confidence:Number.isFinite(value.confidence)?Math.max(0,Math.min(1,value.confidence)):1};}
export function learningOf(q,data){const stored=data?.classifications?.[q.id],c=stored&&(stored.source==='manual'||stored.policyVersion===LEARNING_POLICY&&stored.source==='ai')?(stored.source==='manual'?{...stored,status:'ready'}:stored.status==='pending'&&stored.candidate?{...stored,...stored.candidate}:stored):classifyLearning(q);return requiresLearningReview(q)&&!c.needsReview?{...c,needsReview:true}:c;}
export function matchesSpecialty(c,s){if(s==='pending')return c.status!=='ready';if(c.status!=='ready')return !s;return !s||(s==='numbers'?c.numericKind!=='none':c.methods.includes(s));}
export function reviewKey(id,specialty){return id+':'+specialty;}
export function learningRating(data,qid,specialty){return data?.ratings?.[reviewKey(qid,specialty)];}
export function filterLearning(qs,data,{specialty='',category='',chapter='',review='all',numericKind=''}={},taxonomy,now=Date.now()){return qs.filter(q=>{const c=learningOf(q,data),r=learningRating(data,q.id,specialty||c.primary);return matchesSpecialty(c,specialty)&&(!category||taxonomy?.assignments?.[q.id]===category)&&(!chapter||q.chapter===chapter)&&(!numericKind||c.numericKind===numericKind)&&(review==='all'||review==='due'&&(!r||r.due<=now)||r?.level===review);});}
export function maskNumeric(text){const raw=String(text);if(/^[一二三四五六七八九十]+$/.test(raw.trim()))return'［数值］';const parts=raw.split(/([；;,，])/);if(parts.length>1&&parts.every((v,i)=>i%2===1||bareNumber.test(v.trim())||bareQuantity.test(v.trim())))return parts.map((v,i)=>i%2===1?v:'［数值］').join('');if(bareNumber.test(raw.trim())||bareQuantity.test(raw.trim()))return'［数值］';if(/^(?:[a-zA-Z]\s*\/\s*\d+|\d+(?:[∶:]\d+)+)$/.test(raw.trim()))return raw.replace(bareMathPattern(),'［数值］');let masked='',cursor=0;for(const m of numericSource(raw).matchAll(numericPattern())){masked+=raw.slice(cursor,m.index)+'［数值与单位］';cursor=m.index+m[0].length;}masked+=raw.slice(cursor);return /[=＝]/.test(raw)?masked.replace(bareMathPattern(),'［数值］'):masked;}
export function recallPoints(q){return answerText(q).split(/[；;\n]+/).map(x=>x.trim()).filter(Boolean).slice(0,16);}
export function nextReview(level,now){return now+({weak:10*60000,unsure:86400000,known:7*86400000}[level]??86400000);}

// A correct retry keeps the historical mistake until two distinct China dates pass.
// Manual wrong-review ratings are independent of specialty recall ratings.
export function wrongReviewStates(records,ratings={}){
 const unique=new Map(),anonymous=[];
 for(const r of records??[])if(r?.question_id&&Number.isFinite(r.created)){if(r.id)unique.set(r.id,r);else anonymous.push(r);}
 const states=new Map();
 for(const r of [...unique.values(),...anonymous].sort(compareAttempts)){
  if(r.result?.correct!==true&&r.result?.correct!==false)continue;
  let s=states.get(r.question_id);
  if(r.result.correct===false){s={questionId:r.question_id,bankId:r.bankId,lastWrong:r,correctAttempts:[]};states.set(r.question_id,s);}
  else if(s){const day=new Date(r.created+8*3600000).toISOString().slice(0,10),i=s.correctAttempts.findIndex(a=>a.day===day);const value={...r,day};if(i<0)s.correctAttempts.push(value);else s.correctAttempts[i]=value;}
 }
 for(const s of states.values()){
  const rating=ratings[s.questionId],active=rating&&rating.reviewed>s.lastWrong.created;
  const successes=active&&rating.level==='weak'?s.correctAttempts.filter(a=>a.created>rating.reviewed):s.correctAttempts;
  s.correctDays=successes.length;s.status=active&&rating.level==='known'||s.correctDays>=2?'mastered':'pending';
  s.manual=!!(active&&rating.level==='known');
 }
 return states;
}
export function wrongReviewHistory(records){return [...wrongReviewStates(records).values()].flatMap(s=>[s.lastWrong,...s.correctAttempts].map(r=>({id:r.id,question_id:r.question_id,bankId:r.bankId,created:r.created,result:{correct:r.result.correct}})));}
export function wrongLearningQuestions(qs,records,ratings={},status='pending'){const states=wrongReviewStates(records,ratings);return qs.filter(q=>{const s=states.get(q.id);return s&&(status==='all'||s.status===status);});}
