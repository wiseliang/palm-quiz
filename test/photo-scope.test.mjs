import test from 'node:test';
import assert from 'node:assert/strict';
import {photoFamily,photoTeachingPlan,photoMatchesScope,photoScopeScore,photoReferenceCompatible} from '../server/photo-scope.mjs';
import {createCommonsPhotos,commonsCandidates} from '../server/commons-photos.mjs';
import {renderIllustratedReply} from '../web/diagrams.js';

const page=(title,description='',rights={})=>({title:'File:'+title,imageinfo:[{mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/test.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Test.jpg',extmetadata:{Artist:{value:'作者'},LicenseShortName:{value:'CC BY 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'},ImageDescription:{value:description},...rights}}]});
test('多种钳子按工具大类查找，不被water-pump误识别成水泵',()=>{
 const q='combination slip-joint water-pump round-nose pliers';
 assert.equal(photoFamily(q).id,'pliers');
 assert.deepEqual(photoTeachingPlan(q).map(p=>p.query),['pliers','slip joint pliers']);
 assert.equal(photoFamily('adjustable wrench').id,'wrench');
 assert.equal(photoMatchesScope({title:'Kombinationszangen.jpg'},'pliers'),true);
 assert.equal(photoMatchesScope({title:'Water pump.jpg'},'pliers'),false);
});
test('同类无需型号一致，相关父类可参考，跨类别和同词歧义仍排除',()=>{
 assert.equal(photoMatchesScope({title:'Manometer.jpg'},'pressure-gauge'),true);
 assert.equal(photoMatchesScope({title:'Sgon img.jpg',description:'Male union (plumbing)'},'union'),true);
 for(const photo of [{title:'EETPU shop steward badge.jpg',description:'Electrical and Plumbing Union'},{title:'William Plumbing advertisement.jpg',description:'pipe union fitting'},{title:'US Pipe, Union City.jpg',description:'pipe union metal'},{title:'Grand Union Canal pipe bridge.jpg'},{title:'Iron age strap union fitting (FindID 123).jpg',description:'Metal union fitting archaeological copper alloy'}])assert.equal(photoMatchesScope(photo,'union'),false);
 assert.equal(photoMatchesScope({title:'Bicycle chain flange pin.jpg'},'flange'),false);
 assert.equal(photoMatchesScope({title:'Vacuum tube radio valve.jpg'},'valve'),false);
 assert.equal(photoReferenceCompatible({title:'Gate valve.jpg',matchedQuery:'gate valve'},'four way plug valve'),true);
 assert.equal(photoReferenceCompatible({title:'Pressure gauge.jpg',matchedQuery:'plug valve'},'four way plug valve'),false);
 assert.ok(photoScopeScore({title:'Pipe flange.jpg'},'flange')>photoScopeScore({title:'Tool shed.jpg',description:'contains flanges'},'flange'));
});
test('同类无结果才降到父类，返回明确的相关类别标签',async()=>{
 const queries=[];
 const s=createCommonsPhotos({proxy:'',fetcher:async url=>{
  const u=new URL(url);if(u.hostname!=='commons.wikimedia.org')return new Response(Buffer.from([255,216,255,0]));
  const q=u.searchParams.get('gsrsearch');queries.push(q);
  return Response.json(q.startsWith('industrial valve')?{query:{pages:{one:page('Gate valve.jpg')}}}:{});
 }});
 try{const[p]=await s.search('four way plug valve');assert.equal(queries.length,3);assert.equal(p.referenceLevel,'related');assert.equal(p.referenceLabel,'管路阀门');assert.match(p.referenceNote,/具体类型.*可能不同/);}finally{s.close();}
});
test('类别检索优先设备主体照片，资料图可用但单独标注',async()=>{
 const s=createCommonsPhotos({proxy:'',fetcher:async url=>new URL(url).hostname==='commons.wikimedia.org'?Response.json({query:{pages:{one:page('Tool shed.jpg','contains flanges'),two:page('Pipe flange diagram.jpg'),three:page('Pipe flange.jpg')}}}):new Response(Buffer.from([255,216,255,0]))});
 try{const[p]=await s.search('weld neck flange');assert.equal(p.title,'Pipe flange.jpg');}finally{s.close();}
 const data={query:{pages:{one:page('Union (PSF).png','A drawing of a union (plumbing)',{LicenseShortName:{value:'Public domain'},LicenseUrl:undefined,Artist:undefined})}}};
 const [p]=commonsCandidates(data);assert.equal(p.referenceImageKind,'illustration');assert.match(p.licenseUrl,/Commons:Public_domain/);
 const html=renderIllustratedReply('```photo\n{"query":"pipe union","title":"管道活接"}\n```','scope',true,[{id:'job',status:'done',items:[{...p,id:'image'}]}]);
 assert.match(html,/资料示意图/);assert.doesNotMatch(html,/现场\/实物参考/);
 assert.equal(commonsCandidates({query:{pages:{one:page('Union.jpg','',{LicenseShortName:{value:'Unknown'},LicenseUrl:undefined})}}}).length,0);
});
test('活接读取已核对的Commons资料元数据，避开工会与地名搜索歧义',async()=>{
 let requests=0;
 const s=createCommonsPhotos({proxy:'',fetcher:async url=>{
  const u=new URL(url);if(u.hostname!=='commons.wikimedia.org')return new Response(Buffer.from([255,216,255,0]));
  requests++;assert.equal(u.searchParams.get('titles'),'File:Union (PSF).png');assert.equal(u.searchParams.has('generator'),false);
  return Response.json({query:{pages:{one:page('Union (PSF).png','A pipe fitting connecting two threaded pipes',{LicenseShortName:{value:'Public domain'},LicenseUrl:undefined})}}});
 }});
 try{const[p]=await s.search('threaded pipe union fitting');assert.equal(requests,1);assert.equal(p.referenceLevel,'family');assert.equal(p.referenceImageKind,'illustration');assert.equal(p.referenceLabel,'管道活接');}finally{s.close();}
});
