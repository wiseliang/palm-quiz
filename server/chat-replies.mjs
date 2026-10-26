import {photoRequests,validateIllustration} from '../web/illustrations.js';
import {mathInstructions} from './math-instructions.mjs';
import {randomUUID} from 'node:crypto';
import {visualInstructions,visualModes} from './chat-diagrams.mjs';
function teachingDiagram(text){for(const m of String(text).matchAll(/```diagram[ \t]*\r?\n([\s\S]*?)```/gi)){try{return validateIllustration(JSON.parse(m[1]));}catch{}}return null;}
function onePhoto(text){let n=0;return text.replace(/```photo[ \t]*\r?\n[\s\S]*?```/gi,block=>++n===1?block:'');}
export function registerChatReplies(api,{db,chat,question,studyPrompt=()=>'',onVisuals=()=>{},aiSettings,fail,limit,reserve,release,busy}){
 db.exec(`CREATE TABLE IF NOT EXISTS chat_replies(id TEXT PRIMARY KEY,chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id),user_message_id TEXT NOT NULL,assistant_message_id TEXT NOT NULL,status TEXT NOT NULL,error TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL);CREATE INDEX IF NOT EXISTS idx_chat_replies_chat ON chat_replies(chat_id,created);UPDATE chat_replies SET status='failed',error='服务重启，回答已中断；已收到的文字保留，请重新提问。' WHERE status='running';`);
 if(!db.prepare('PRAGMA table_info(chat_replies)').all().some(c=>c.name==='illustrate'))db.exec('ALTER TABLE chat_replies ADD COLUMN illustrate INTEGER NOT NULL DEFAULT 0');
 if(!db.prepare('PRAGMA table_info(chat_replies)').all().some(c=>c.name==='visual_mode'))db.exec("ALTER TABLE chat_replies ADD COLUMN visual_mode TEXT NOT NULL DEFAULT 'auto'");
 let stopped=false;
 const snapshot=id=>db.prepare('SELECT id,status,error,assistant_message_id AS messageId,updated FROM chat_replies WHERE chat_id=? ORDER BY rowid DESC LIMIT 1').get(id)??null;
 api.post('/chats/:id/replies',(req,res)=>{
  const c=chat(req.params.id,req.user),text=req.body.text,requestId=req.body.requestId,illustrate=req.body.illustrate===true,mode=req.body.visualMode??'auto';if(!visualModes.has(mode))throw fail(400,'请选择有效的配图方式');
  if(typeof text!=='string'||!text.trim()||text.length>4000)throw fail(400,'请输入 1–4000 字问题');
  if(typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId))throw fail(400,'消息编号无效');
  const previous=db.prepare('SELECT * FROM chat_replies WHERE id=?').get(requestId);
  if(previous){if(previous.chat_id!==c.id||previous.user_id!==req.user.id)throw fail(409,'消息编号冲突');const original=db.prepare('SELECT text FROM messages WHERE id=?').get(previous.user_message_id);if(original?.text!==text.trim()||!!previous.illustrate!==illustrate||previous.visual_mode!==mode)throw fail(409,'消息编号与问题不一致');return res.status(202).json({id:previous.id,status:previous.status});}
  limit('chat:'+req.user.id,20,600000);if(busy.has(c.id)||!reserve())throw fail(429,'AI 正在处理其他请求，请稍后重试');busy.add(c.id);
  const userMessageId=randomUUID(),assistantMessageId=randomUUID(),now=Date.now();
  try{db.exec('BEGIN');db.prepare('INSERT INTO messages VALUES(?,?,?,?,?)').run(userMessageId,c.id,'user',text.trim(),now);db.prepare('INSERT INTO messages VALUES(?,?,?,?,?)').run(assistantMessageId,c.id,'assistant','',now);db.prepare('INSERT INTO chat_replies(id,chat_id,user_id,user_message_id,assistant_message_id,status,error,created,updated,illustrate,visual_mode) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(requestId,c.id,req.user.id,userMessageId,assistantMessageId,'running',null,now,now,illustrate?1:0,mode);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');busy.delete(c.id);release();throw e;}
  res.status(202).json({id:requestId,status:'running'});
  void generate(c,req.user.id,text.trim(),requestId,userMessageId,assistantMessageId,illustrate,mode);
 });
 async function generate(c,userId,text,id,userMessageId,assistantMessageId,illustrate,mode){
  let latest='',lastWrite=0,flushTimer=null;
  const persist=()=>{clearTimeout(flushTimer);flushTimer=null;if(stopped)return;db.prepare('UPDATE messages SET text=? WHERE id=?').run(latest,assistantMessageId);db.prepare('UPDATE chat_replies SET updated=? WHERE id=?').run(Date.now(),id);lastWrite=Date.now();};
  try{
   const history=db.prepare('SELECT role,text FROM messages WHERE chat_id=? AND id NOT IN (?,?) AND text<>? ORDER BY rowid DESC LIMIT 16').all(c.id,userMessageId,assistantMessageId,'').reverse();const q=c.question_id?question(c.question_id,{id:userId}):null;
   const result=await aiSettings.ask('请用中文回答学习问题，清楚解释推理，不冒充参考答案。'+mathInstructions+(illustrate?visualInstructions(mode):'本次只用文字解释，不附示意图或绘图代码。')+studyPrompt(c,{id:userId},text)+'\n'+JSON.stringify({question:q?{type:q.type,question:q.question,options:q.options,answer:q.answer,analysis:q.analysis}:null,history,message:text}),userId,undefined,{onText:content=>{latest=content;if(Date.now()-lastWrite>=150)persist();else if(!flushTimer){flushTimer=setTimeout(persist,150-(Date.now()-lastWrite));flushTimer.unref();}},shouldStop:()=>stopped});
   if(stopped)return;if(typeof result.text!=='string'||!result.text.trim())throw Error('模型未返回文字，请重试');latest=illustrate?onePhoto(result.text):result.text;persist();
   if(illustrate){
    onVisuals(c,assistantMessageId,latest);
    if(photoRequests(latest).length&&!teachingDiagram(latest)){
     const base=latest.replace(/```diagram[ \t]*\r?\n[\s\S]*?```/gi,'');
     try{
      const supplement=await aiSettings.ask('请根据题目、追问和已有讲解，补绘一张能帮助读懂考点的教学示意图。只返回一个合法diagram块，不重复正文，不检索照片。'+visualInstructions('illustration')+'\n'+JSON.stringify({question:q?{question:q.question,answer:q.answer}:null,message:text,history:history.slice(-4),explanation:base}),userId,result.selection,{shouldStop:()=>stopped,onText:content=>{latest=base+'\n\n'+content;if(Date.now()-lastWrite>=150)persist();}});
      if(stopped)return;const scene=teachingDiagram(supplement.text);if(!scene)throw Error('示意图未完整生成');latest=base+'\n\n```diagram\n'+JSON.stringify(scene)+'\n```';
     }catch(e){if(stopped)return;latest=base+'\n\n教学示意图暂未生成成功，可点击“按本题考点重新画图讲解”重试；实物照片会独立检索。';}
     persist();
    }
   }
   db.prepare("UPDATE chat_replies SET status='done',error=NULL,updated=? WHERE id=?").run(Date.now(),id);
  }catch(e){if(!stopped){persist();db.prepare("UPDATE chat_replies SET status='failed',error=?,updated=? WHERE id=?").run(String(e.message).slice(0,500),Date.now(),id);}}
  finally{clearTimeout(flushTimer);busy.delete(c.id);release();}
 }
 return {snapshot,close(){stopped=true;}};
}
