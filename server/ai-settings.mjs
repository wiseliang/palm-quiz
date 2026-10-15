// Personal defaults; execution remains validated against the live Codex catalog.
export function registerAiSettings(api,{db,codex,fail}){
 db.exec(`CREATE TABLE IF NOT EXISTS ai_preferences(user_id TEXT PRIMARY KEY REFERENCES users(id),model TEXT,reasoning_effort TEXT,updated INTEGER NOT NULL);`);
 const saved=id=>{const p=db.prepare('SELECT model,reasoning_effort,updated FROM ai_preferences WHERE user_id=?').get(id);return {model:p?.model??null,reasoningEffort:p?.reasoning_effort??null,updated:p?.updated??null};};
 const catalog=async(refresh=false)=>{if(typeof codex.listModels!=='function')throw fail(503,'暂时无法读取模型列表，请稍后刷新');try{return await codex.listModels({refresh});}catch{throw fail(503,'读取 Codex 模型列表失败，请检查连接后重试');}};
 async function resolve(userId,snapshot){
  const selection=snapshot??saved(userId),model=selection.model??process.env.QUIZ_MODEL??null,effort=selection.reasoningEffort??null;
  if(typeof codex.listModels!=='function'&&!model&&!effort)return {};
  const models=await catalog();const chosen=model?models.find(m=>m.model===model):models.find(m=>m.isDefault)??models[0];
  if(!chosen)throw fail(400,model?'已选模型不在当前可用列表中，请到“我的 → AI 模型设置”重新选择':'当前没有可用模型，请稍后刷新');
  const supported=chosen.supportedReasoningEfforts??[];
  if(effort&&!supported.some(e=>e.reasoningEffort===effort))throw fail(400,'已选推理强度不再受支持，请重新选择');
  return {model:chosen.model,reasoningEffort:effort??chosen.defaultReasoningEffort??null};
 }
 api.get('/ai/models',async(req,res)=>{
  const models=await catalog(req.query.refresh==='1'),configured=process.env.QUIZ_MODEL??null;
  const defaultModel=configured?models.find(m=>m.model===configured):models.find(m=>m.isDefault)??models[0];
  res.json({models,serverDefault:{model:defaultModel?.model??configured,reasoningEffort:defaultModel?.defaultReasoningEffort??null,available:!!defaultModel}});
 });
 api.get('/ai/settings',(req,res)=>res.json(saved(req.user.id)));
 api.put('/ai/settings',async(req,res)=>{
  const {model=null,reasoningEffort=null}=req.body??{};
  if((model!==null&&(typeof model!=='string'||!model||model.length>120))||(reasoningEffort!==null&&(typeof reasoningEffort!=='string'||!reasoningEffort||reasoningEffort.length>50)))throw fail(400,'模型或推理强度格式无效');
  if(!model&&reasoningEffort)throw fail(400,'选择跟随服务器默认时，请同时使用默认推理强度');
  if(model){const models=await catalog();const chosen=models.find(m=>m.model===model);if(!chosen)throw fail(400,'此模型不在当前可用列表中，请刷新后选择');if(reasoningEffort&&!chosen.supportedReasoningEfforts.some(e=>e.reasoningEffort===reasoningEffort))throw fail(400,'此模型不支持所选推理强度');}
  db.prepare('INSERT INTO ai_preferences VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET model=excluded.model,reasoning_effort=excluded.reasoning_effort,updated=excluded.updated').run(req.user.id,model,reasoningEffort,Date.now());res.json(saved(req.user.id));
 });
 return {saved,resolve,ask:async(prompt,userId,snapshot,options)=>{const choice=await resolve(userId,snapshot);return {text:await codex.ask(prompt,choice,options),selection:choice};}};
}
