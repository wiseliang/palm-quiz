import {Codex} from '../server/codex.mjs';
const ai=new Codex({cwd:'/home/codex/.local/share/palm-quiz-data/ai-workspace'});ai.home='/home/codex/.local/share/palm-quiz-data/codex-home';
try{const models=await ai.listModels();for(const m of models)console.log(JSON.stringify({model:m.model,default:m.isDefault,efforts:m.supportedReasoningEfforts.map(e=>e.reasoningEffort),defaultEffort:m.defaultReasoningEffort}));if(!models.length)process.exitCode=1;}catch(e){console.error(e.message);process.exitCode=1;}finally{ai.close();}
