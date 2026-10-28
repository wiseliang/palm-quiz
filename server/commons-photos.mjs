import{photoTeachingPlan,photoMatchesScope,photoScopeScore,teachingReferenceNote}from'./photo-scope.mjs';
import {ProxyAgent,fetch as networkFetch} from 'undici';
const mediaHosts=new Set(['upload.wikimedia.org','thumb.wikimedia.org']);
const clean=s=>String(s??'').replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|#39);/g,m=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[m])).replace(/&#(\d+);/g,(_m,n)=>{const i=Number(n);return i>0&&i<=0x10ffff?String.fromCodePoint(i):'';}).trim();
export function safePhotoUrl(value,kind='media'){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||(kind==='media'?!mediaHosts.has(u.hostname):u.hostname!=='commons.wikimedia.org'))throw Error('图片来源域名无效');return u;}
export function photoMime(bytes){if(bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return'image/jpeg';if(bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return'image/png';if(bytes.length>12&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return'image/webp';throw Error('图源未返回有效的照片文件');}
export function commonsCandidates(data){
 const pages=Object.values(data?.query?.pages??{}).sort((a,b)=>(a.index??0)-(b.index??0));
 return pages.flatMap(p=>{try{
  const info=p.imageinfo?.[0],e=info?.extmetadata??{},license=clean(e.LicenseShortName?.value),publicDomain=/^(?:CC0|CC 0|Public domain)/i.test(license);
  const author=clean(e.Artist?.value||e.Credit?.value)||(publicDomain?'来源页未署名（公有领域资料）':''),title=clean(p.title.replace(/^File:/,'')),description=clean(e.ImageDescription?.value);
  if(!info||!['image/jpeg','image/png','image/webp'].includes(info.mime)||!/^(?:CC BY(?:-SA)? [\d.]+|CC0|CC 0|Public domain)/i.test(license)||!author)return[];
  const rights=e.LicenseUrl?.value||(publicDomain?(/^CC ?0/i.test(license)?'https://creativecommons.org/publicdomain/zero/1.0/':'https://commons.wikimedia.org/wiki/Commons:Public_domain'):'');
  if(!rights||/\b(?:logo|icon|symbol|map)\b/i.test(title))return[];
  const referenceImageKind=/diagram|schematic|drawing|illustration|line art|cutaway|cross[ -]?section|\(PSF\)|示意|图解/i.test(title+' '+description)?'illustration':'reference';
  const sourceUrl=safePhotoUrl(info.descriptionurl,'source').href,url=safePhotoUrl(info.thumburl||info.url).href,licenseUrl=new URL(rights.startsWith('//')?'https:'+rights:rights);
  if(licenseUrl.protocol!=='https:'||!['creativecommons.org','commons.wikimedia.org'].includes(licenseUrl.hostname))return[];
  return[{title,author:author.slice(0,400),license,licenseUrl:licenseUrl.href,sourceUrl,url,referenceImageKind,description:description.slice(0,1500)}];
 }catch{return[];}});
}
// Preserve the equipment noun phrase even when the model appends component names.
export function equipmentQuery(query){
 const clean=query.trim().replace(/\b(?:cutaway|cross[ -]?section|sectional|internal|structure|photograph|photo|real)\b/gi,' ').replace(/\s+/g,' ').trim();
 const head=/\b(?:valve|gauge|pump|compressor|turbine|filter|motor|transformer|boiler|meter|sensor|regulator|exchanger|separator|reactor|fitting|transmitter|flowmeter)\b/i.exec(clean);
 const end=head?head.index+head[0].length:0,tail=clean.slice(end).trim();
 return head&&head.index>0&&(!tail||/^(?:(?:disc|handle|dial|pointer|impeller|casing|body|actuator|stem|spring)\s*)+$/i.test(tail))?clean.slice(0,end).trim():clean;
}
export function photoMatchesTopic(photo,query){
 const norm=s=>String(s).toLowerCase().replace(/\bthree\b/g,'3').replace(/\bfour\b/g,'4').replace(/\bdouble\b/g,'dual').replace(/\b(nipple|valve|pump|fitting|union|coupling)s\b/g,'$1').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const words=norm(equipmentQuery(query)).split(' ').filter(Boolean),text=norm(photo.title+' '+(photo.description??''));
 // Search wording may change; the original device subtype must still be evidenced.
 const head=words.findIndex(w=>/^(?:valve|gauge|pump|compressor|turbine|filter|motor|transformer|boiler|meter|sensor|regulator|exchanger|separator|reactor|fitting|transmitter|flowmeter)$/.test(w)),core=(head>=0?words.slice(Math.max(0,head-1),head+1):words.slice(-2)).join(' ');
 return !!words.length&&text.includes(core)&&words.every(w=>text.split(' ').includes(w));
}
// Teaching references may differ in brand/model; retain the equipment family.
export function teachingPhotoQuery(query){
 const words=equipmentQuery(query).toLowerCase().replace(/[^\p{L}\p{N} -]+/gu,' ').split(/\s+/).filter(Boolean);
 const head=words.findIndex(w=>/^(?:valve|gauge|pump|compressor|turbine|filter|motor|transformer|boiler|meter|sensor|regulator|exchanger|separator|reactor|fitting|transmitter|flowmeter)$/.test(w));
 if(words.some(w=>/^nipples?$/.test(w)))return 'pipe nipple';
 if(words.some(w=>/^unions?$/.test(w))&&words.includes('pipe'))return 'pipe union';
 if(words.includes('centrifugal')&&words.includes('pump'))return 'centrifugal pump';
 if(head<1)return equipmentQuery(query);
 const start=head>=2&&words[head-2]==='slam'&&words[head-1]==='shut'?head-2:head-1;
 return words.slice(start,head+1).join(' ');
}
export function photoSearchQueries(query){return [...new Set([query.trim(),equipmentQuery(query),teachingPhotoQuery(query)].filter(Boolean))].slice(0,3);}
export function createCommonsPhotos({proxy=process.env.PALM_MEDIA_PROXY??process.env.HTTPS_PROXY??'',fetcher=networkFetch}={}){
 const dispatcher=proxy?new ProxyAgent(proxy):null;const headers={'User-Agent':'PalmQuiz/0.11 educational image reference (https://github.com/wiseliang/palm-quiz)','Accept':'application/json'};
 async function request(url,kind,max){let u=safePhotoUrl(url,kind);for(let hops=0;hops<4;hops++){const r=await fetcher(u,{...(dispatcher?{dispatcher}:{}),headers,redirect:'manual',signal:AbortSignal.timeout(15000)});if([301,302,303,307,308].includes(r.status)){const next=new URL(r.headers.get('location'),u);await r.body?.cancel();u=safePhotoUrl(next,kind);continue;}if(!r.ok){await r.body?.cancel();throw Error('图片服务暂不可用（'+r.status+'）');}const length=Number(r.headers.get('content-length'));if(length>max){await r.body?.cancel();throw Error('图片文件过大');}const parts=[];let total=0;for await(const chunk of r.body){total+=chunk.length;if(total>max)throw Error('图片文件过大');parts.push(Buffer.from(chunk));}return Buffer.concat(parts);}throw Error('图片服务重定向过多');}
 async function searchExact(query,requiredQuery,step=null){if(typeof query!=='string'||!query.trim()||query.length>140)throw Error('图片检索主题无效');const u=new URL('https://commons.wikimedia.org/w/api.php');for(const[k,v]of Object.entries({action:'query',format:'json',generator:'search',gsrsearch:query+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'20',prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:'960',iiextmetadatafilter:'LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription',gsrsort:'relevance'}))u.searchParams.set(k,v);if(step?.files){for(const k of ['generator','gsrsearch','gsrnamespace','gsrlimit','gsrsort'])u.searchParams.delete(k);u.searchParams.set('titles',step.files.join('|'));}const data=JSON.parse((await request(u,'source',1500000)).toString('utf8')),licensed=commonsCandidates(data),candidates=licensed.filter(p=>step?photoMatchesScope(p,step.scope):photoMatchesTopic(p,requiredQuery)).sort((a,b)=>(a.referenceImageKind==='illustration')-(b.referenceImageKind==='illustration')||(step?photoScopeScore(b,step.scope)-photoScopeScore(a,step.scope):0));if(!candidates.length)throw Object.assign(Error('暂无匹配设备的可用实物照片'),{code:'PHOTO_NOT_FOUND',reason:Object.keys(data?.query?.pages??{}).length&&!licensed.length?'license':'topic'});let last;for(const item of candidates.slice(0,2)){try{const bytes=await request(item.url,'media',6*1024*1024),mime=photoMime(bytes);return[{...item,bytes,mime}];}catch(e){last=e;}}throw last??Error('参考照片加载失败');}
 async function search(query){
  if(typeof query!=='string'||!query.trim()||query.length>140)throw Error('图片检索主题无效');
  let last;const plan=photoTeachingPlan(query);
  if(plan.length){for(const step of plan){try{const photos=await searchExact(step.query,step.query,step);return photos.map(p=>({...p,matchedQuery:step.query,referenceLevel:step.level,referenceLabel:step.label,broadened:true,referenceNote:teachingReferenceNote(step,query)}));}catch(e){last=e;if(e.code!=='PHOTO_NOT_FOUND')throw e;}}throw Object.assign(Error(last?.reason==='license'?'类别检索结果缺少可核验的作者或许可信息，可继续查看本题教学示意图。':'暂未找到匹配设备类别的参考图，可继续查看本题教学示意图或重试找图。'),{code:'PHOTO_NOT_FOUND'});}
  for(const candidate of photoSearchQueries(query)){try{const photos=await searchExact(candidate,candidate);return photos.map(p=>({...p,matchedQuery:equipmentQuery(candidate),broadened:candidate!==query.trim()||equipmentQuery(candidate)!==candidate,referenceNote:candidate!==query.trim()?'同类设备教学参考，品牌、型号、通数或内部构造可能不同。仅辅助辨认外观，具体原理以本题示意图为准。':'设备外观参考；内部结构和动作过程请结合本题示意图。'}));}catch(e){last=e;if(e.code!=='PHOTO_NOT_FOUND')throw e;}}
  throw Object.assign(Error(last?.reason==='license'?'检索结果缺少可核验的作者或许可信息，暂不能作为实物参考图显示。':'暂未找到与该设备匹配的实物照片，可换用设备名称检索或选择AI结构示意图。'),{code:'PHOTO_NOT_FOUND'});
 }
 return{search,close(){dispatcher?.destroy().catch(()=>{});}};
}
