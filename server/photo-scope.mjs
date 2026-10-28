// Exterior recognition: match a useful equipment family, not every model/part word.
const norm=s=>String(s??'').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim();
const definitions=[
 ['pliers','钳类工具',/\bpliers?\b|水泵钳|圆嘴钳|尖嘴钳|钢丝钳|鲤鱼钳|钳子/,['pliers','slip joint pliers'],/\b(?:pliers?|pincers?|zange\w*|kombinationszangen)\b|钳子|钢丝钳|水泵钳/],
 ['wrench','扳手与管钳',/\bwrench(?:es)?\b|\bspanners?\b|扳手|管钳/,['wrench','pipe wrench'],/\b(?:wrench(?:es)?|spanners?)\b|扳手|管钳/],
 ['union','管道活接',/\bunion\b|\bunions\b|活接|由任/,['"union (plumbing)"','"pipe union"','"union fitting"'],/\bunion\b|\bunions\b|活接/, 'fitting'],
 ['nipple','螺纹短接',/\bnipples?\b|短接|短节/,['pipe nipple','threaded nipple'],/\bnipples?\b|短接|短节/, 'fitting'],
 ['flange','法兰',/\bflanges?\b|法兰/,['pipe flange','flange'],/\bflanges?\b|法兰/, 'fitting'],
 ['orifice','孔板计量装置',/\borifice\b|孔板/,['orifice fitting','orifice meter'],/\borifice\b|孔板/, 'flowmeter'],
 ['plug-valve','旋塞阀',/\bplug valve\b|旋塞阀/,['plug valve','stopcock'],/\bplug valve\b|\bstopcock\b|旋塞阀/, 'valve'],
 ['gate-valve','闸阀',/\bgate valve\b|闸阀/,['gate valve','sluice valve'],/\bgate valve\b|\bsluice valve\b|闸阀/, 'valve'],
 ['ball-valve','球阀',/\bball valve\b|球阀/,['ball valve'],/\bball valve\b|球阀/, 'valve'],
 ['butterfly-valve','蝶阀',/\bbutterfly valve\b|蝶阀/,['butterfly valve'],/\bbutterfly valve\b|蝶阀/, 'valve'],
 ['shutoff','切断阀',/\bslam shut\b|\bshut off\b|切断阀/,['gas shut off valve','slam shut valve'],/\b(?:shut off|shutoff|slam shut|emergency shutdown)\b.*\bvalve\b|切断阀/, 'valve'],
 ['check-valve','止回阀',/\bcheck valve\b|\bnon return valve\b|止回阀/,['check valve'],/\b(?:check|non return) valve\b|止回阀/, 'valve'],
 ['valve','管路阀门',/\bvalves?\b|阀门/,['industrial valve','pipeline valve'],/\b(?:valves?|stopcock)\b|阀门/],
 ['pressure-transmitter','压力传感器与变送器',/\bpressure.*(?:transmitter|sensor|transducer)\b|压力.*(?:变送器|传感器)/,['pressure transducer','pressure sensor'],/\bpressure.*(?:transmitter|sensor|transducer)\b|压力.*(?:变送器|传感器)/],
 ['pressure-gauge','压力表',/\bpressure gauge\b|\bmanometers?\b|压力表|压力计/,['pressure gauge','manometer'],/\bpressure gauge\b|\bmanometers?\b|压力表|压力计/],
 ['regulator','调压器',/\bregulator\b|调压器|调压阀/,['gas pressure regulator','gas regulator'],/\bregulator\b|调压器|调压阀/],
 ['centrifugal','离心泵',/\bcentrifugal\b.*\bpump\b|离心泵/,['centrifugal pump'],/\bcentrifugal\b.*\bpump\b|离心泵/, 'pump'],
 ['metering','计量泵',/\b(?:metering|dosing)\b.*\bpump\b|计量泵|注醇泵/,['metering pump','dosing pump'],/\b(?:metering|dosing)\b.*\bpump\b|计量泵/, 'pump'],
 ['diaphragm','隔膜泵',/\bdiaphragm\b.*\bpump\b|隔膜泵/,['diaphragm pump'],/\bdiaphragm\b.*\bpump\b|隔膜泵/, 'pump'],
 ['pump','泵类设备',/\bpumps?\b|泵/,['industrial pump','water pump'],/\bpumps?\b|泵/],
 ['flowmeter','流量计',/\bflow ?meter\b|流量计/,['flow meter','flowmeter'],/\bflow ?meters?\b|流量计/],
 ['compressor','压缩机',/\bcompressors?\b|压缩机/,['gas compressor','air compressor'],/\bcompressors?\b|压缩机/],
 ['filter','过滤设备',/\bfilters?\b|过滤器|过滤分离/,['industrial filter','filter housing'],/\bfilters?\b|过滤器/],
 ['separator','分离设备',/\bseparators?\b|分离器/,['gas separator','oil gas separator'],/\bseparators?\b|分离器/],
 ['fitting','管道连接件',/\b(?:pipe|plumbing) fittings?\b|管件/,['pipe fittings','plumbing fittings'],/\b(?:pipe|plumbing|threaded)\b.*\b(?:fittings?|coupling|elbow|union|nipple|flange)\b|\b(?:union|nipple|flange|elbow|coupling)\b.*\b(?:pipe|plumbing)\b|管件/],
];
const catalog=definitions.map(([id,label,query,queries,match,parent])=>({id,label,query,queries,match,parent}));
const find=id=>catalog.find(x=>x.id===id);
export function photoFamily(query){const q=norm(query);return catalog.find(f=>f.query.test(q));}
function contextualMatch(photo,f){const text=norm(photo.title+' '+(photo.description??''));if(!f.match.test(text))return false;
 if(['valve','regulator','filter'].includes(f.id)&&/\b(?:radio|vacuum tube|electron tube|engine|tire|tyre|voltage|camera|lens|optical)\b/.test(text))return false;
 if(/\b(?:advertisement|poster|newspaper|badge|emblem|findid)\b/.test(norm(photo.title)))return false;
 if(f.id==='union'&&/\b(?:trade union|plumbing union|labor union|labour union|shop steward|badge|flag|emblem)\b/.test(text)&&!/\b(?:union fitting|pipe union|union coupling)\b/.test(text))return false;
 if(f.id==='flange'&&/\b(?:bicycle|railway|railroad|wheel|pin)\b/.test(text)&&!/\b(?:pipe|piping|plumbing|steel)\b/.test(text))return false;
 if(f.id==='union'&&!/\b(?:pipes?|plumbing|thread\w*|sgon)\b|管|活接|由任/.test(text))return false;
 if(f.id==='union'&&/\b(?:union city|union canal|union road|union street|trade union|plumbers union)\b/.test(text))return false;
 if(f.id==='union'&&!/\b(?:pipe|plumbing|threaded|steel|brass|metal) unions?\b|\bunions? (?:plumbing|fittings?|coupling|pipe|threaded)\b|\bunion psf\b|活接|由任/.test(text))return false;
 if(['union','nipple'].includes(f.id)&&!/\b(?:pipe|plumbing|fitting|thread|coupling|brass|steel|metal|pvc|sgon)\b|管|接头/.test(text))return false;
 if(f.id==='valve'&&!/\b(?:gate|ball|plug|butterfly|check|globe|shut|industrial|pipeline|water|gas|steam|hydraulic|pneumatic|stopcock|control|pressure|pipe)\b|阀/.test(text))return false;
 return true;
}
export function photoTeachingPlan(query){const family=photoFamily(query);if(!family)return[];const plan=family.queries.map(q=>({query:q,scope:family.id,label:family.label,level:'family'}));if(family.id==='union')plan.unshift({query:'pipe union',scope:'union',label:family.label,level:'family',files:['File:Union (PSF).png']});const parent=find(family.parent);if(parent)plan.push({query:parent.queries[0],scope:parent.id,label:parent.label,level:'related'});return plan;}
export function photoMatchesScope(photo,scope){const family=find(scope);return !!family&&contextualMatch(photo,family);}
export function photoScopeScore(photo,scope){const f=find(scope);if(!f)return 0;const title=norm(photo.title);return (f.match.test(title)?100:0)+(f.queries.some(q=>title.includes(q))?20:0)+(contextualMatch({title:photo.title},f)?10:0);}
export function photoReferenceCompatible(item,query){
 const plan=photoTeachingPlan(query);
 if(plan.some(step=>photoMatchesScope(item,step.scope)))return true;
 // Legacy caches did not save descriptions. Use their search term only when the
 // actual title does not already identify a different device or a known false hit.
 if(photoFamily(item.title+' '+(item.description??''))||/\b(?:badge|shop steward|trade union|radio|vacuum tube)\b/i.test(item.title??''))return false;
 return plan.some(step=>photoMatchesScope({title:item.matchedQuery??''},step.scope));
}
export function teachingReferenceNote(step,query){return step.level==='related'?`未找到更贴近“${query}”的图片，先用${step.label}帮助认识外观。具体类型、接口或结构可能不同，不按这张图判断本题内部原理；细节结合教学示意图。`:`${step.label}外观参考，帮助认识这类设备或工具长什么样；品牌、型号、通数或内部构造可能不同，具体考点结合教学示意图。`;}
