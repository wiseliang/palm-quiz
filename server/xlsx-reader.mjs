import {Worker} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {IMPORT_LIMITS} from './import-limits.mjs';
// Inspect the ZIP directory before decompression; spreadsheets do not need ZIP64.
export function checkXlsxArchive(bytes){
 const b=Buffer.from(bytes);let end=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(b.readUInt32LE(i)===0x06054b50&&i+22+b.readUInt16LE(i+20)===b.length){end=i;break;}
 if(end<0)throw Error('Excel文件不是有效的XLSX压缩包');
 const count=b.readUInt16LE(end+10),size=b.readUInt32LE(end+12),start=b.readUInt32LE(end+16);
 if(b.readUInt16LE(end+4)||b.readUInt16LE(end+6)||count===65535||count>10000||start+size>end)throw Error('Excel压缩结构或文件数量超出安全限制');
 let offset=start,total=0;
 for(let i=0;i<count;i++){
  if(offset+46>end||b.readUInt32LE(offset)!==0x02014b50)throw Error('Excel压缩目录无效');
  const unpacked=b.readUInt32LE(offset+24);total+=unpacked;
  if(unpacked===0xffffffff||total>256*1024*1024)throw Error('Excel解压内容超过256MB，请拆分文件');
  offset+=46+b.readUInt16LE(offset+28)+b.readUInt16LE(offset+30)+b.readUInt16LE(offset+32);
 }
 if(offset!==start+size)throw Error('Excel压缩目录长度无效');
}
export async function readXlsxTables(file){
 const bytes=file.buffer??await readFile(file.path);checkXlsxArchive(bytes);
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL('./xlsx-worker.mjs',import.meta.url),{workerData:{bytes,limits:IMPORT_LIMITS},resourceLimits:{maxOldGenerationSizeMb:256}});
  let settled=false;const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(timer);void w.terminate();err?reject(err):resolve(result);};
  const timer=setTimeout(()=>finish(Error('Excel读取超过45秒，请拆分工作表后重试')),45000);timer.unref();
  w.once('message',m=>finish(m.error?Error(m.error):null,m.tables));w.once('error',()=>finish(Error('Excel读取超过内存限制或格式无效，请拆分文件')));w.once('exit',code=>{if(!settled)finish(Error('Excel读取中断（'+code+'），请检查文件'));});
 });
}
