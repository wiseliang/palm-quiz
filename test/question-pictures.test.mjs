import test from 'node:test';
import assert from 'node:assert/strict';
import {pictureRowsFromHtml} from '../server/docx-pictures.mjs';
import {normalizeQuestionImages,renderQuestionImages} from '../web/illustrations.js';
import {normalizeQuestion} from '../server/domain.mjs';
import {importFile,recognizeDocumentQuestions} from '../server/importer.mjs';
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=';
test('原题图片只接受受限栅格，拒绝远程URL、SVG、伪造格式和过量图片',()=>{
 assert.equal(normalizeQuestionImages([{src,alt:'原图'}])[0].src,src);
 for(const value of [[{src:'https://example.com/1.png'}],[{src:'data:image/svg+xml;base64,PHN2Zz4='}],[{src:'data:image/png;base64,YWJj'}],Array(7).fill({src}),{src}])assert.throws(()=>normalizeQuestionImages(value));
 assert.match(renderQuestionImages({images:[{src,alt:'<答案>'}]}),/&lt;答案&gt;/);
});
test('Word识图表逐行关联原图、非连续题号与原答案，不拿分值当答案',()=>{
 const r=pictureRowsFromHtml(`<p>安全标识识别（抽考）</p><table><tr><td>题号</td><td>标识图片</td><td>标识名称（请作答）</td><td>分值</td></tr><tr><td>7</td><td><img src="${src}"></td><td></td><td>1</td></tr><tr><td>12</td><td><img src="${src}"></td><td>示例名称</td><td>1</td></tr></table>`);
 assert.equal(r.questions.length,2);assert.equal(r.questions[0].sourceRow,7);assert.deepEqual(r.questions[0].answer,[]);assert.equal(r.questions[0].answerSource,'missing');assert.equal(r.questions[1].sourceRow,12);assert.deepEqual(r.questions[1].answer,['示例名称']);assert.equal(r.questions[1].images[0].src,src);
 assert.equal(recognizeDocumentQuestions({text:'普通文字',imageQuestions:r.questions,imageSections:r.sections,warnings:[]}).candidates.length,2);
});
test('图片及AI参考答案来源在标准化与JSON再导入后保留',async()=>{
 const raw={type:'essay',question:'写出标识名称',answer:['参考名称'],images:[{src,alt:'原题第7题图片'}],answerSource:'ai',needsReview:true};
 const q=normalizeQuestion(raw);assert.equal(q.images[0].src,src);
 const p=await importFile({originalname:'pictures.json',buffer:Buffer.from(JSON.stringify([q]))});
 assert.equal(p.questions.length,1);assert.equal(p.questions[0].answerSource,'ai');assert.equal(p.questions[0].needsReview,true);assert.equal(p.questions[0].images[0].src,src);
 assert.throws(()=>normalizeQuestion({...raw,images:{src}}));
});
