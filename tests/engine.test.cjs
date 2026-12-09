const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../dist/engine.js');
function question(s,level='easy',answer='BUMI'){
  s.pending={team:0,question:{id:'q'+s.used.length,level,answer},running:true,deadline:2000};
  return s.pending;
}
test('answer matching ignores case, outer/extra whitespace and Unicode width',()=>{
  const p=question(E.initial(),'easy','BULU TANGKIS');
  for(const answer of ['bulu tangkis',' BULU  TANGKIS ','bulu\n tangkis','ｂｕｌｕ　ｔａｎｇｋｉｓ'])assert.equal(E.answerResult(p,answer,1000),'correct');
  assert.equal(E.answerResult(p,'bulutangkis',1000),'wrong');
});
test('wrong answers are not graded by partial match; signs remain meaningful',()=>{
  const p=question(E.initial());
  assert.equal(E.answerResult(p,'BUM',1000),'wrong');
  assert.equal(E.answerResult(p,'MARS',1000),'wrong');
  p.question.answer='-1';assert.equal(E.answerResult(p,'1',1000),'wrong');
});
test('blank input cannot submit; paused timer can submit while time remains; expiration wins over a late answer',()=>{
  const p=question(E.initial());
  assert.equal(E.answerResult(p,'  ',1000),null);
  assert.equal(E.answerResult(p,'BUMI',1999),'correct');
  assert.equal(E.answerResult(p,'BUMI',2000),'timeout');
  assert.equal(E.answerResult(p,'',2001),'timeout');
  p.running=false;p.deadline=null;p.ms=4500;
  assert.equal(E.answerResult(p,'  ',1000),null);
  assert.equal(E.answerResult(p,'BUMI',1000),'correct');
  assert.equal(E.answerResult(p,'MARS',1000),'wrong');
  p.ms=0;assert.equal(E.answerResult(p,'BUMI',1000),'timeout');
  p.ms=4500;p.result='correct';assert.equal(E.answerResult(p,'BUMI',1000),null);
});
test('submitted answer awards once, advances easy/hard, and rejects duplicate grading',()=>{
  const s=E.initial();question(s);
  E.grade(s,E.answerResult(s.pending,'bumi',1000),50);
  assert.deepEqual(s.teams[0],{position:2,points:1});
  assert.equal(E.grade(s,'wrong',50),false);assert.equal(s.used.length,1);
  question(s,'hard');E.grade(s,E.answerResult(s.pending,'bumi',1000),50);
  assert.deepEqual(s.teams[0],{position:5,points:4});
  question(s);E.grade(s,E.answerResult(s.pending,'mars',1000),50);
  assert.deepEqual(s.teams[0],{position:4,points:3});
});
test('timeout consumes the question, leaves points/position, and can end the game',()=>{
  const s=E.initial();s.teams[0]={position:4,points:3};question(s);
  E.grade(s,'timeout',1);assert.deepEqual(s.teams[0],{position:4,points:3});
  assert.equal(s.used.length,1);assert.deepEqual(s.ended,{reason:'exhausted',winners:[0]});
});
test('start and finish are clamped; crossing finish wins immediately',()=>{
  const s=E.initial();question(s);E.grade(s,'wrong',50);
  assert.deepEqual(s.teams[0],{position:1,points:0});
  s.teams[0]={position:29,points:28};question(s,'hard');E.grade(s,'correct',50);
  assert.deepEqual(s.teams[0],{position:30,points:31});assert.deepEqual(s.ended,{reason:'finish',winners:[0]});
});
test('ties after bank exhaustion share victory',()=>{
  const s=E.initial();s.used=['q'];s.teams[2].points=8;s.teams[3].points=8;
  assert.deepEqual(E.outcome(s,1),{reason:'exhausted',winners:[2,3]});
});
test('all 30 board cells follow contiguous zigzag steps',()=>{
  const cells=new Set();for(let i=1;i<=30;i++){const a=E.coords(i);cells.add(a.row+','+a.col);if(i<30){const b=E.coords(i+1);assert.equal(Math.abs(a.row-b.row)+Math.abs(a.col-b.col),1);}}
  assert.equal(cells.size,30);assert.deepEqual(E.coords(1),{row:4,col:0});assert.deepEqual(E.coords(30),{row:0,col:5});
});
