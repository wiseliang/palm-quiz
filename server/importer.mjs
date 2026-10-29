import {extractDocxPictures} from './docx-pictures.mjs';
import {readXlsxTables} from './xlsx-reader.mjs';
import mammoth from 'mammoth';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {mkdtemp,rm,writeFile,readFile,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {recognizeProcedureDocument} from './document-structure.mjs';
import {normalizeQuestion,parseText} from './domain.mjs';
import {IMPORT_LIMITS,sourceLimitLabel} from './import-limits.mjs';
const exec=promisify(execFile);
import {recognizeTables,parseCsv,previewRows} from './structured-import.mjs';
export async function recognizeFile(file){
 if(!file.buffer&&file.path)file={...file,buffer:await readFile(file.path)};
 const ext=path.extname(file.originalname).toLowerCase();
 if(ext==='.xlsx'){
  const tables=await readXlsxTables(file);
  return recognizeTables(tables);
 }
 if(ext==='.csv'){let text=file.buffer.toString('utf8').replace(/^\uFEFF/,'');if(text.includes('\uFFFD'))text=new TextDecoder('gb18030').decode(file.buffer);return recognizeTables([{name:'默认章节',rows:parseCsv(text)}]);}
 if(ext==='.json'){const raw=parseText(file.buffer.toString('utf8'));return raw.length?previewRows(raw):null;}
 return null;
}
export async function importFile(file){
 const structured=await recognizeFile(file);if(structured)return structured;
 const ext=path.extname(file.originalname).toLowerCase();
 if(['.xlsx','.csv'].includes(ext))throw Object.assign(Error('未识别到题目列，请检查题干、答案或选项列，或选择自动识别使用 AI 辅助。'),{code:'STRUCTURE_NOT_RECOGNIZED'});
 if(!['.json','.txt','.docx','.pdf','.png','.jpg','.jpeg'].includes(ext))throw Error('支持 XLSX、CSV、DOCX、TXT、JSON、PDF、PNG、JPG；旧版 XLS/DOC 请先另存为新格式');
 const doc=await extractDocument(file);const procedure=recognizeDocumentQuestions(doc);if(procedure){procedure.warnings=[...new Set([...procedure.warnings,...doc.warnings])];return procedure;}const raw=parseText(doc.text);if(!raw.length)throw Object.assign(Error('未识别到题目，请选择自动识别使用 AI 辅助。'),{code:'STRUCTURE_NOT_RECOGNIZED'});
 return previewRows(raw,doc.warnings);
}

// AI path preserves the document text instead of requiring template headers.
export async function extractDocument(file,{onProgress=()=>{},shouldStop=()=>false,checkpointDir}={}){
 const ext=path.extname(file.originalname).toLowerCase(),warnings=[];
 const check=()=>{if(shouldStop())throw Error('导入任务已暂停');};
 const checkText=text=>{if(text.length>IMPORT_LIMITS.maxSourceChars)throw Error(`提取内容超过 ${sourceLimitLabel()}，请拆分资料或调整服务器上限`);return text;};
 const buffer=async()=>file.buffer??await readFile(file.path);
 if(['.txt','.csv','.json'].includes(ext)){
  const bytes=await buffer();let text=bytes.toString('utf8').replace(/^\uFEFF/,'');
  if(text.includes('\uFFFD')){try{const decoded=new TextDecoder('gb18030',{fatal:true}).decode(bytes);if(!decoded.includes('\uFFFD')){text=decoded;warnings.push('文件按 GB18030 编码读取，请核对中文。');}}catch{}}
  return {text:checkText(text),warnings};
 }
 if(ext==='.xlsx'){
  const tables=await readXlsxTables(file),lines=[];
  for(const sheet of tables){check();lines.push('\n【工作表：'+sheet.name+'】');for(const row of sheet.rows)lines.push(row.join(' | '));}
  return {text:checkText(lines.join('\n')),warnings};
 }

 if(ext==='.docx'){const bytes=await buffer(),r=await mammoth.extractRawText({buffer:bytes}),pictures=await extractDocxPictures(bytes);return {text:checkText(r.value),...pictures,warnings:[...pictures.warnings,...(pictures.imageQuestions.length?['已按原表行提取识图题及原图；原卷空答案需要补充，图片与题号仍须核对。']:['Word 的复杂公式或非识图表格中的图片需核对。'])]};}
 if(!['.pdf','.png','.jpg','.jpeg'].includes(ext))throw Error('不支持的文件格式');
 const dir=await mkdtemp(path.join(os.tmpdir(),'palm-quiz-ai-'));
 try{
  const input=file.path??path.join(dir,'input'+ext);if(!file.path)await writeFile(input,file.buffer,{mode:0o600});check();
  if(ext!=='.pdf'){const r=await exec('tesseract',[input,'stdout','-l','chi_sim+eng'],{timeout:60000,maxBuffer:16*1024*1024});check();return {text:checkText(r.stdout),warnings:['图片先经 OCR 转为文字，再由 AI 整理；图表、符号及答案仍需核对。']};}
  const info=await exec('pdfinfo',[input],{timeout:15000});const pages=Number(info.stdout.match(/Pages:\s+(\d+)/)?.[1]??0);if(!pages||pages>IMPORT_LIMITS.maxPdfPages)throw Error(`PDF 单次最多 ${IMPORT_LIMITS.maxPdfPages} 页，请拆分后导入`);
  const chunks=[];let scanned=0,chars=0;if(checkpointDir)await mkdir(checkpointDir,{recursive:true,mode:0o700});
  for(let n=1;n<=pages;n++){
   check();const cache=checkpointDir?path.join(checkpointDir,String(n).padStart(5,'0')+'.json'):null;let page;
   if(cache){try{const c=JSON.parse(await readFile(cache,'utf8'));if(typeof c.text==='string')page=c;}catch{}}
   if(!page){
    let text=(await exec('pdftotext',['-f',String(n),'-l',String(n),'-layout',input,'-'],{timeout:20000,maxBuffer:16*1024*1024})).stdout;let ocr=false;
    if(text.replace(/\s/g,'').length<30){const prefix=path.join(dir,'page-'+n);await exec('pdftoppm',['-f',String(n),'-l',String(n),'-singlefile','-scale-to','2000','-png',input,prefix],{timeout:45000});check();text=(await exec('tesseract',[prefix+'.png','stdout','-l','chi_sim+eng'],{timeout:60000,maxBuffer:16*1024*1024})).stdout;ocr=true;await rm(prefix+'.png',{force:true});}
    page={text,ocr};if(cache){await writeFile(cache+'.tmp',JSON.stringify(page),{mode:0o600});const {rename}=await import('node:fs/promises');await rename(cache+'.tmp',cache);}
   }
   if(page.ocr)scanned++;const block=`\n【第 ${n} 页】\n${page.text}`;chars+=block.length+1;if(chars>IMPORT_LIMITS.maxSourceChars)throw Error(`PDF 提取文字超过 ${sourceLimitLabel()}，请拆分文件`);chunks.push(block);onProgress({completed:n,total:pages,scanned});
  }
  check();if(scanned)warnings.push(`PDF 中 ${scanned} 页使用 OCR 识别，请核对图表、公式和答案。`);return {text:chunks.join('\n'),warnings};
 }finally{await rm(dir,{recursive:true,force:true});}
}

export function recognizeDocumentQuestions(doc){
 const base=recognizeProcedureDocument(doc.text);if(!doc.imageQuestions?.length)return base;
 const names=new Set(doc.imageSections??[]),kept=(base?.candidates??[]).filter(q=>!names.has(q.question));
 return previewRows([...kept,...doc.imageQuestions],[...(base?.warnings??[]).filter(w=>!w.includes('当前文字提取未包含')), ...(doc.warnings??[])],{kind:'docx-pictures',pictureQuestions:doc.imageQuestions.length,originalProjects:base?.recognition?.projects??null});
}
