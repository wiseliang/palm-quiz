import mammoth from 'mammoth';
import {normalizeQuestionImages} from '../web/illustrations.js';
const text=s=>s.replace(/<[^>]+>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' '})[x]).replace(/&#(\d+);/g,(_m,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):'').replace(/\s+/g,' ').trim();
export function pictureRowsFromHtml(html){
 const questions=[],sections=[];
 for(const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)){
  const rows=[...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)],cells=r=>[...r.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>m[1]);if(!rows.length)continue;
  const header=cells(rows[0][1]).map(text),picture=header.findIndex(x=>/图片|图示|标识图/.test(x)),answer=header.findIndex(x=>/名称|答案/.test(x)),number=header.findIndex(x=>/题号|序号/.test(x));if(picture<0||answer<0)continue;
  const before=html.slice(0,table.index),paragraphs=[...before.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)],section=text(paragraphs.at(-1)?.[1]??'识图题');sections.push(section);
  for(const [i,row]of rows.slice(1).entries()){
   const c=cells(row[1]),n=number>=0?text(c[number]??''):String(i+1),images=[...(c[picture]??'').matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)].map(m=>({src:m[1],alt:`原题第${n||i+1}题图片`}));if(!images.length)continue;
   const original=text(c[answer]??'');
   questions.push({type:'essay',question:`识别下图标识，写出其名称。（原表第${n||i+1}题）`,images:normalizeQuestionImages(images),answer:original?[original]:[],answerSource:original?'original':'missing',chapter:section.replace(/[（(].*$/,'').slice(0,100)||'识图题',needsReview:true,sourceQuote:original,sourceRow:Number(n)||i+1,sourceSheet:section,importNotes:[original?'原表图片与答案已按同一行对应，请核对。':'原卷答案栏为空；请补充参考答案并核对后入库。']});
  }
 }
 return{questions,sections};
}
export async function extractDocxPictures(buffer){
 let total=0;const warnings=[];
 const result=await mammoth.convertToHtml({buffer},{convertImage:mammoth.images.imgElement(async image=>{
  if(!['image/png','image/jpeg','image/webp'].includes(image.contentType)){warnings.push('存在暂不支持的Word图片格式，请转为PNG/JPEG/WebP后核对。');return{alt:'原图格式不支持'};}
  const bytes=await image.read();total+=bytes.length;if(total>24*1024*1024)throw Error('Word原题图片合计超过24MB，请拆分文件');
  const src='data:'+image.contentType+';base64,'+bytes.toString('base64');normalizeQuestionImages([{src}]);return{src};
 })});
 const extracted=pictureRowsFromHtml(result.value);return{imageQuestions:extracted.questions,imageSections:extracted.sections,warnings};
}
