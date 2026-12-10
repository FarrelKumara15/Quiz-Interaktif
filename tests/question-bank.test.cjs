const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const E=require('../dist/engine.js');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../bank-soal-error-correction.json'),'utf8'));
test('Error Correction pack has 50 questions per level with distinct stable identifiers',()=>{
  assert.equal(data.length,100);assert.equal(data.filter(q=>q.level==='easy').length,50);assert.equal(data.filter(q=>q.level==='hard').length,50);
  assert.equal(new Set(data.map(q=>q.id)).size,100);
  for(const q of data){assert.ok(q.text.trim()&&q.text.length<=500);assert.equal(typeof q.answer,'string');assert.match(q.answer,/^[a-zA-Z0-9]+$/);assert.ok(q.answer.length<=10);}
});
test('Browser default bank and JSON import are identical',()=>{
  const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/questions.js'),'utf8'),context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.DEFAULT_QUESTIONS)),data);
});
test('Numeric codes retain leading zeroes and short symbols remain valid answers',()=>{
  const get=id=>data.find(q=>q.id===id);
  for(const [id,answer] of [['ec-easy-20','1950'],['ec-easy-33','P1'],['ec-hard-35','0110111'],['ec-hard-36','0110011'],['ec-hard-37','000'],['ec-hard-38','S4S2S1'],['ec-hard-40','P0']]){
    const q=get(id);assert.equal(q.answer,answer);assert.equal(E.answerResult({question:q,running:true,deadline:2000},answer.toLowerCase(),1000),'correct');
  }
  assert.equal(E.answerResult({question:get('ec-hard-37'),running:true,deadline:2000},'0',1000),'wrong');
});
