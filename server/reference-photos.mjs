import{ProxyAgent,fetch as networkFetch}from'undici';
import{createCommonsPhotos,photoMime,exteriorPhotoQuery,photoMatchesTopic,equipmentQuery}from'./commons-photos.mjs';
// Reviewed primary product pages; never turn model-supplied URLs into fetch targets.
export const officialProducts=Object.freeze([
 {id:'daniel-senior',matches:q=>((/\b(?:dual|double)[ -]?chamber\b/i.test(q)&&/\borifice\b/i.test(q))||/双腔.*孔板|孔板.*双腔|\bsenior\s+orifice/i.test(q))&&!/\bsingle[ -]?chamber\b/i.test(q),title:'Daniel Senior 双腔孔板阀／孔板装置（厂商产品参考）',author:'Daniel Measurement & Control（来源官网）',sourceUrl:'https://daniel.com/?page_id=2787',imageUrl:'https://daniel.com/wp-content/uploads/2022/03/Senior-Dual-Chamber-Orifice-Fitting-dn.png',topic:'dual chamber orifice fitting'},
 {id:'fisher-ose',matches:q=>/\bslam[ -]?shut\b/i.test(q)||/燃气.*(?:安全|紧急)切断阀|超压切断阀/.test(q),title:'Fisher OSE 燃气紧急切断阀（厂商产品参考）',author:'Emerson / Fisher（来源官网）',sourceUrl:'https://www.emerson.com/en/final-control/products/fisher-ose',imageUrl:'https://www.emerson.com/is/image/emerson/prod_fran_ose_3-1?fmt=png-alpha&wid=960',topic:'gas slam shut valve'},
]);
export function safeOfficialImageUrl(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!officialProducts.some(p=>{const expected=new URL(p.imageUrl);return u.hostname===expected.hostname&&u.pathname===expected.pathname&&u.search===expected.search;}))throw Error('非已核验的厂商产品图片地址');return u;}
export function createReferencePhotos({proxy=process.env.PALM_MEDIA_PROXY??process.env.HTTPS_PROXY??'',fetcher=networkFetch,commons}={}){
 const publicPhotos=commons??createCommonsPhotos({proxy,fetcher}),dispatcher=proxy?new ProxyAgent(proxy):null;
 async function productImage(product,query){let url=safeOfficialImageUrl(product.imageUrl);for(let hop=0;hop<3;hop++){
  const r=await fetcher(url,{...(dispatcher?{dispatcher}:{}),redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'PalmQuiz educational product reference','Accept':'image/png,image/jpeg,image/webp'}});
  if([301,302,303,307,308].includes(r.status)){const next=new URL(r.headers.get('location'),url);await r.body?.cancel();url=safeOfficialImageUrl(next);continue;}
  if(!r.ok){await r.body?.cancel();throw Error('厂商图片服务暂不可用');}if(Number(r.headers.get('content-length'))>6*1024*1024){await r.body?.cancel();throw Error('图片文件过大');}
  let size=0;const parts=[];for await(const chunk of r.body){size+=chunk.length;if(size>6*1024*1024)throw Error('图片文件过大');parts.push(Buffer.from(chunk));}const bytes=Buffer.concat(parts),mime=photoMime(bytes);
  return[{title:product.title,author:product.author,license:'厂商官方产品资料 · 未声明开放许可',licenseUrl:product.sourceUrl,sourceUrl:product.sourceUrl,sourceKind:'official-product',referenceNote:'厂商公开产品资料参考，非你的现场；具体型号及布置可能不同。版权与使用条件以原站为准。',matchedQuery:equipmentQuery(query),broadened:true,bytes,mime}];
 }throw Error('厂商图片服务重定向过多');}
 return{async search(query){if(typeof query!=='string'||!query.trim()||query.length>140)throw Error('图片检索主题无效');if(!exteriorPhotoQuery(query))throw Object.assign(Error('这类实物照只能看外观，不能支撑题目的内部结构讲解，请改用结构示意图。'),{code:'PHOTO_NOT_FOUND'});const product=officialProducts.find(p=>p.matches(query)&&photoMatchesTopic({title:p.topic+' '+p.title},query));let officialError;if(product)try{return await productImage(product,query);}catch(e){officialError=e;}
  try{return await publicPhotos.search(query);}catch(e){if(officialError&&e.code==='PHOTO_NOT_FOUND')throw Error('厂商产品图暂不可用，公开图库也没有匹配照片，请稍后重试');throw e;}
 },close(){publicPhotos.close?.();dispatcher?.destroy().catch(()=>{});}};
}
