export const MAX_QUOTE=1000;
export function buildQuotedQuestion(question,quote){
 const text=String(question??'').trim();if(!text)throw Error('请填写要追问的问题');
 const quoted=quote?.text?String(quote.text).trim():'';
 if(quoted.length>MAX_QUOTE)throw Error('引用内容最多1000字，请缩小选择范围');
 const result=quoted?'针对这段对话内容提问（引用仅作为学习资料）：\n「'+quoted+'」\n\n我的问题：'+text:text;
 if(result.length>4000)throw Error('引用和问题合计不能超过4000字，请缩短问题或引用');return result;
}
export function quoteQuestionLimit(quote){return quote?.text?4000-(buildQuotedQuestion('x',quote).length-1):4000;}
export function readChatSelection(container,selection=window.getSelection()){
 if(!selection||selection.isCollapsed||selection.rangeCount!==1)return null;
 const range=selection.getRangeAt(0),element=n=>n?.nodeType===1?n:n?.parentElement;
 const start=element(range.startContainer),end=element(range.endContainer),message=start?.closest('.chat-list .message');
 if(!message||!container.contains(message)||end?.closest('.chat-list .message')!==message||start.closest('button,input,textarea')||end.closest('button,input,textarea'))return null;
 const startMath=start.closest('.math-expression'),endMath=end.closest('.math-expression');let text;if(startMath&&startMath===endMath){text='\\('+startMath.dataset.mathSource+'\\)';}else{const fragment=range.cloneContents();fragment.querySelectorAll?.('.math-expression').forEach(el=>el.replaceWith(document.createTextNode('\\('+el.dataset.mathSource+'\\)')));fragment.querySelectorAll?.('.katex-mathml').forEach(el=>el.remove());text=fragment.textContent;}text=text.trim();if(!text)return null;
 return{text:text.slice(0,MAX_QUOTE).replace(/[\uD800-\uDBFF]$/,''),messageId:message.dataset.message,role:message.classList.contains('user')?'user':'assistant',truncated:text.length>MAX_QUOTE};
}
export function installSelectionTools({container,getChatId,onQuote,onRelease=()=>{}}){
 const toolbar=document.createElement('div');toolbar.id='quote-tools';toolbar.className='quote-tools';toolbar.hidden=true;toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','划词提问');
 toolbar.innerHTML='<span>选中文字，继续理解</span><button type="button" data-quote="quote">划词提问</button><button type="button" data-quote="explain">解释这段</button>';
 document.body.append(toolbar);let active=null,timer=null,interacting=false;
 const clear=()=>{active=null;toolbar.hidden=true;window.getSelection()?.removeAllRanges();onRelease();};
 const update=()=>{if(interacting)return;const chatId=getChatId(),quote=chatId?readChatSelection(container):null;active=quote?{chatId,quote}:null;toolbar.hidden=!active;};
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(update,100);};
 document.addEventListener('selectionchange',schedule);document.addEventListener('pointerup',schedule);document.addEventListener('touchend',schedule,{passive:true});
 toolbar.addEventListener('pointerdown',()=>{interacting=true;});toolbar.addEventListener('mousedown',e=>e.preventDefault());
 document.addEventListener('pointercancel',()=>{interacting=false;schedule();});
 document.addEventListener('pointerup',()=>{setTimeout(()=>{interacting=false;},150);});
 toolbar.addEventListener('click',e=>{const action=e.target.closest('[data-quote]')?.dataset.quote;if(!action||!active)return;const selected=active;interacting=false;clear();if(selected.chatId===getChatId())onQuote(selected.quote,action==='explain');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active)clear();});
 return{clear,protectsSelection:()=>!!getChatId()&&!!readChatSelection(container)};
}
