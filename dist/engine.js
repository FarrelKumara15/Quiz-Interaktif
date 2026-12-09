(function(root){
  const initial=()=>({teams:Array.from({length:4},()=>({position:1,points:0})),selected:0,used:[],logs:[],pending:null,ended:null});
  function move(state,team,delta){const t=state.teams[team];t.position=Math.max(1,Math.min(30,t.position+delta));t.points=Math.max(0,t.points+delta);}
  function outcome(state,total){const finisher=state.teams.findIndex(t=>t.position>=30);if(finisher!==-1)return{reason:'finish',winners:[finisher]};if(total===0||state.used.length<total)return null;const best=Math.max(...state.teams.map(t=>t.points));return{reason:'exhausted',winners:state.teams.map((t,i)=>t.points===best?i:-1).filter(i=>i!==-1)};}
  function grade(state,result,total){if(!state.pending||state.pending.result)return false;const p=state.pending;const delta=result==='correct'?(p.question.level==='easy'?1:3):result==='wrong'?-1:0;move(state,p.team,delta);state.used.push(p.question.id);state.logs.unshift({team:p.team,delta,label:result==='correct'?'Benar · '+(p.question.level==='easy'?'Mudah':'Sulit'):result==='wrong'?'Jawaban salah':'Waktu habis'});p.result=result;p.delta=delta;state.ended=outcome(state,total);return true;}
  function coords(position){const r=Math.floor((position-1)/6),offset=(position-1)%6;return{row:4-r,col:r%2?5-offset:offset};}
  function normalizeAnswer(value){return String(value??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('id-ID');}
  function answerResult(pending,answer,now=Date.now()){
    if(!pending||pending.result)return null;
    if((pending.running&&Number.isFinite(pending.deadline)&&now>=pending.deadline)||(Number.isFinite(pending.ms)&&pending.ms<=0))return 'timeout';
    if(!normalizeAnswer(answer))return null;
    return normalizeAnswer(answer)===normalizeAnswer(pending.question.answer)?'correct':'wrong';
  }
  const api={initial,move,outcome,grade,coords,normalizeAnswer,answerResult};root.QuizEngine=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
