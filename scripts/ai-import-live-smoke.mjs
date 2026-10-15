import {createApp} from '../server/index.mjs';
import {chromium} from 'playwright-core';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const source=`日常基础练习 / 第一章\n请将以下内容整理成题库。\n① 单项选择：下面哪个数字是偶数？ A、3  B、4  C、5  D、7\n② 多项选择：请找出所有偶数。A、2；B、3；C、4；D、5\n③ 判断正误：平面三角形的内角和是180度。（ ）\n④ 填空：一年共有____个月。\n⑤ 简答：为什么学习后应及时复习？\n\n参考答案\n第1题 B；第2题 AC；第3题 正确；第4题 12。\n第5题未提供参考答案，请自行作答。`;
const dir=await mkdtemp(path.join(os.tmpdir(),'pq-real-ai-import-'));const s=createApp({dataDir:dir,worker:false,adminPassword:'LiveTest123!'});const listener=s.app.listen(0,'127.0.0.1');await new Promise(r=>listener.once('listening',r));const base='http://127.0.0.1:'+listener.address().port;
let browser;
try{
 const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password:'LiveTest123!'})});const {token}=await login.json();const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const response=await fetch(base+'/api/imports/ai',{method:'POST',headers,body:JSON.stringify({text:source,title:'五种题型混排试卷',inferAnswers:true})});const job=await response.json();assert.equal(response.status,202);console.log('已创建真实 AI 导入任务，正在整理混排资料…');
 await s.tickAiImport();const done=await (await fetch(base+'/api/imports/ai/'+job.id,{headers})).json();if(done.status!=='done')throw Error(done.error??JSON.stringify(done));const preview=done.preview;
 console.log('真实 AI 识别题数',preview.total,'有效题数',preview.questions.length,'待补全',preview.errors.length);console.log('识别题型',preview.candidates.map(q=>q.type).join(','),'答案来源',preview.candidates.map(q=>q.answerSource).join(','));
 assert.equal(preview.total,5);assert.equal(preview.errors.length,0);assert.deepEqual(new Set(preview.candidates.map(q=>q.type)),new Set(['single','multiple','judge','blank','essay']));assert.equal(preview.candidates.find(q=>q.type==='essay').answerSource,'ai');assert.deepEqual(preview.candidates.find(q=>q.type==='multiple').answer,['A','C']);
 await writeFile('/home/codex/workspace/projects/default/outbox/掌心刷题_AI导入示例.txt',source);
 browser=await chromium.launch({executablePath:'/opt/google/chrome/chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const page=await browser.newPage({viewport:{width:412,height:915}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/');await page.locator('#username').fill('admin');await page.locator('#password').fill('LiveTest123!');await page.locator('#login-form button').click();await page.getByText('今天，也进步一点。').waitFor();await page.locator('[data-action=import]').click();await page.screenshot({path:'/home/codex/workspace/projects/default/outbox/掌心刷题_v0.2_AI导入界面.png',fullPage:true});await page.locator('[data-import-job]').first().click();await page.getByText('核对导入结果').waitFor();await page.screenshot({path:'/home/codex/workspace/projects/default/outbox/掌心刷题_v0.2_AI整理结果.png',fullPage:true});assert.deepEqual(errors,[]);
 const commit=await fetch(base+'/api/imports/commit',{method:'POST',headers,body:JSON.stringify({previewId:preview.id,title:'真实 AI 导入样例',questions:preview.questions,confirmAiAnswers:true})});assert.equal(commit.status,200);console.log('真实 AI 导入、来源标记、预览展示与确认入库全部通过。');
}catch(e){console.error(e.message);process.exitCode=1;}finally{await browser?.close();await new Promise(r=>listener.close(r));s.close();await rm(dir,{recursive:true,force:true});}
