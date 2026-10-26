const compact=value=>String(value??'').replace(/\s+/g,' ').trim();
const title=value=>{const s=compact(value);return s.length>180?s.slice(0,180)+'…':s;};
const parse=value=>{try{return JSON.parse(value??'null');}catch{return null;}};
// Resolve titles on read so existing question chats benefit without a migration.
export function listChats(db,userId){
 const rows=db.prepare(`SELECT c.*,q.data AS question_data,b.title AS bank_title,
 s.summary AS study_summary,s.scope AS study_scope,sb.title AS study_bank_title,
 (SELECT substr(m.text,1,300) FROM messages m WHERE m.chat_id=c.id AND m.role='user' ORDER BY m.rowid LIMIT 1) AS first_message
 FROM chats c
 LEFT JOIN questions q ON q.id=c.question_id LEFT JOIN banks b ON b.id=q.bank_id
 LEFT JOIN study_chats s ON s.chat_id=c.id LEFT JOIN banks sb ON sb.id=s.bank_id
 WHERE c.user_id=? AND (b.id IS NULL OR b.owner=? OR b.shared=1)
 AND (sb.id IS NULL OR sb.owner=? OR sb.shared=1)
 ORDER BY c.created DESC,c.rowid DESC`).all(userId,userId,userId);
 return rows.map(row=>{const {question_data,bank_title,study_summary,study_scope,study_bank_title,first_message,...chat}=row;
  if(chat.question_id){const q=parse(question_data);return {...chat,title:q?title(q.question)||'题目追问':'原题已删除',subtitle:q?[bank_title,compact(q.chapter)].filter(Boolean).join(' · '):'题目追问'};}
  if(study_summary){const summary=parse(study_summary),scope=parse(study_scope);return {...chat,title:(scope?.kind==='bank'?'题库学习 · ':'章节讲解 · ')+title(summary?.title||scope?.chapter||chat.title),subtitle:[study_bank_title,scope?.point?scope.chapter:null].filter(Boolean).join(' · ')};}
  return {...chat,title:title(first_message)||chat.title,subtitle:'学习答疑'};
 });
}
