const types={single:'单选题',multiple:'多选题',judge:'判断题',blank:'填空题',essay:'简答题'};
const shuffled=rows=>{const out=[...rows];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
export function selectExamQuestions(questions,body){
 if(!Object.hasOwn(body,'typeCounts')){const count=Math.min(Math.max(Number(body.count)||20,1),120,questions.length);if(!count)throw Error('题库为空');return shuffled(questions).slice(0,count).map(q=>q.id);}
 const counts=body.typeCounts;if(!counts||typeof counts!=='object'||Array.isArray(counts)||Object.keys(counts).some(k=>!Object.hasOwn(types,k)))throw Error('题型数量设置无效');
 let total=0;const picked=[];
 for(const[type,label]of Object.entries(types)){const count=Object.hasOwn(counts,type)?counts[type]:0;if(typeof count!=='number'||!Number.isInteger(count)||count<0||count>120)throw Error(label+'数量须为0至120的整数');total+=count;}
 if(total<1||total>120)throw Error('考试总题量须为1至120题');
 for(const[type,label]of Object.entries(types)){const count=counts[type]??0,pool=questions.filter(q=>q.type===type);if(count>pool.length)throw Error(`${label}仅有${pool.length}题，无法抽取${count}题，请调整数量`);picked.push(...shuffled(pool).slice(0,count));}
 return shuffled(picked).map(q=>q.id);
}
