import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='/home/codex/.local/share/palm-quiz-data';
const password=(await readFile(dir+'/initial-admin.txt','utf8')).match(/密码：(.*)/)[1];
const browser=await chromium.launch({executablePath:'/opt/google/chrome/chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],proxy:{server:'http://127.0.0.1:7897',bypass:'127.0.0.1,localhost'}});
const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:1});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('https://wiseliang.cloud/palm-quiz/');await page.locator('#username').fill('admin');await page.locator('#password').fill(password);await page.locator('#login-form button').click();await page.getByText('今天，也进步一点。').waitFor();await page.waitForTimeout(1000);
 await page.screenshot({path:'/home/codex/workspace/projects/default/outbox/掌心刷题_首页预览.png',fullPage:true});
 await page.locator('[data-bank]').first().click();await page.getByText('AI 解析进度').waitFor();await page.screenshot({path:'/home/codex/workspace/projects/default/outbox/掌心刷题_题库预览.png',fullPage:true});
 await page.locator('[data-mode=order]').click();await page.locator('[data-index="0"]').click();await page.locator('[data-option=B]').click();await page.locator('[data-action=submit-answer]').click();await page.getByText('Codex AI 解析 · 供参考').waitFor();await page.screenshot({path:'/home/codex/workspace/projects/default/outbox/掌心刷题_解析预览.png',fullPage:true});
 await page.locator('[data-action=ask-question]').click();await page.locator('#chat-form textarea').fill('请用一句话解释偶数的定义。');await page.locator('#chat-form button').click();await page.locator('.message:not(.user)').filter({hasNotText:'正在思考'}).first().waitFor({timeout:170000});
 await page.screenshot({path:'/home/codex/workspace/projects/default/outbox/掌心刷题_追问预览.png',fullPage:true});assert.deepEqual(errors,[]);console.log('线上验证通过：HTTPS 登录、题库、真实解析、真实追问。');
}catch(e){console.error(e.message);await page.screenshot({path:'/tmp/palm-quiz-production-error.png',fullPage:true});process.exitCode=1;}finally{await browser.close();}
