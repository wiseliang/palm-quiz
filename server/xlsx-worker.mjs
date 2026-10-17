import {parentPort,workerData} from 'node:worker_threads';
import ExcelJS from 'exceljs';
try{
 const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(workerData.bytes));
 if(!book.worksheets.length)throw Error('表格为空');
 let chars=0,cells=0,rows=0,slots=0;
 const tables=book.worksheets.map(sheet=>{
  const sparse=[],columns=new Set();
  sheet.eachRow(row=>{
   const values=[];
   row.eachCell((cell,col)=>{
    const text=cell.text;if(!text.trim())return;
    chars+=text.length;cells++;
    if(chars>workerData.limits.maxSourceChars)throw Error('表格文字超过 '+workerData.limits.maxSourceChars.toLocaleString('zh-CN')+' 字符，请拆分资料或调整服务器上限');
    if(cells>1000000)throw Error('Excel有效单元格超过100万，请拆分工作表');
    columns.add(col);if(columns.size>256)throw Error('Excel有效列超过256列，请移除无关列');
    values.push([col,text]);
   });
   if(values.length){if(++rows>100000)throw Error('Excel有效行超过10万行，请拆分工作表');sparse.push(new Map(values));}
  });
  const order=[...columns].sort((a,b)=>a-b);slots+=order.length*sparse.length;if(slots>2000000)throw Error('Excel有效表格范围超过200万格，请拆分工作表');
  return{name:sheet.name,rows:sparse.map(row=>order.map(col=>row.get(col)??''))};
 });
 parentPort.postMessage({tables});
}catch(e){parentPort.postMessage({error:String(e.message).slice(0,300)});}
