(() => {
'use strict';
const $=id=>document.getElementById(id), E=window.QuizEngine;
const colors=['#b6a0f6','#87d7b0','#f3b66f','#82bafa'];
const key='adu-pintar-v1', clone=v=>JSON.parse(JSON.stringify(v));
let bank=clone(window.DEFAULT_QUESTIONS),state=E.initial(),history=[],busy=false,timerId=null,deadline=0,toastId;
try{const saved=JSON.parse(localStorage.getItem(key));if(saved&&Array.isArray(saved.bank)&&saved.state?.teams?.length===4){bank=validateBank(saved.bank);state=saved.state;history=(saved.history||[]).slice(-80);if(state.pending?.running){state.pending.deadline??=Date.now()+state.pending.ms;state.pending.ms=Math.max(0,state.pending.deadline-Date.now());}}}catch{ /* Start safely when stored data is unavailable. */ }
function persist(){try{localStorage.setItem(key,JSON.stringify({bank,state,history}));$('saveStatus').textContent='Tersimpan otomatis di browser ini';}catch{$('saveStatus').textContent='Penyimpanan browser tidak tersedia · ekspor soal sebagai cadangan';}}
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;}
function avatar(i){const a=el('span','team-avatar',i+1);a.style.setProperty('--team',colors[i]);return a;}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastId);toastId=setTimeout(()=>$('toast').classList.remove('show'),3200);}
function remember(){const s=clone(state);s.pending=null;history.push(s);if(history.length>80)history.shift();}
function remaining(level){return bank.filter(q=>!state.used.includes(q.id)&&(!level||q.level===level));}
function bankTotal(){return state.used.length+remaining().length;}
function validateBank(data){if(!Array.isArray(data)||data.length>1000)throw Error('Gunakan daftar JSON berisi maksimal 1.000 soal.');const ids=new Set();return data.map(q=>{if(!q||!['easy','hard'].includes(q.level)||typeof q.text!=='string'||!q.text.trim()||q.text.length>500||typeof q.answer!=='string'||!q.answer.trim()||q.answer.length>60)throw Error('Setiap soal harus memiliki level easy/hard, text (maks. 500 karakter), dan answer (maks. 60 karakter).');const id=typeof q.id==='string'&&q.id&&!ids.has(q.id)?q.id:crypto.randomUUID();ids.add(id);return{id,level:q.level,text:q.text.trim(),answer:q.answer.trim().toUpperCase()};});}
function buildBoard(){for(let row=0;row<5;row++)for(let col=0;col<6;col++){const r=4-row,n=r*6+(r%2?6-col:col+1);const cell=el('div','cell'+(n===1?' start':n===30?' finish':''));cell.dataset.position=n;cell.append(el('span','cell-num',String(n).padStart(2,'0')));if(n===1||n===30)cell.append(el('span','cell-label',n===1?'START':'FINISH'));if(n===30)cell.append(el('span','finish-mark','⚑'));else cell.append(el('span','cell-dir',n%6===0?'↑':r%2?'←':'→'));$('cells').append(cell);}
for(let i=0;i<4;i++){const p=el('div','piece');p.id='piece-'+i;p.style.setProperty('--team',colors[i]);p.setAttribute('aria-label','Bidak Kelompok '+(i+1));p.innerHTML=`<svg class="fighter" viewBox="0 0 34 40" aria-hidden="true"><ellipse cx="17" cy="37" rx="11" ry="2" fill="#000" opacity=".2"/><path d="M10 27L8 36H14L17 29L20 36H26L24 26" fill="${colors[i]}" stroke="#131a25" stroke-width="1.5"/><rect x="7" y="16" width="20" height="15" rx="7" fill="${colors[i]}" stroke="#131a25" stroke-width="1.5"/><circle cx="17" cy="10" r="8" fill="${colors[i]}" stroke="#131a25" stroke-width="1.5"/><path d="M12 9h3m4 0h3" stroke="#172333" stroke-width="2"/><path d="M14 13h6" stroke="#172333" stroke-width="1.4"/><text x="17" y="27" text-anchor="middle" font-size="10" font-weight="800" fill="#172333">${i+1}</text><rect x="2" y="19" width="9" height="9" rx="4" fill="${colors[i]}" stroke="#131a25" stroke-width="1.5"/><g class="glove"><rect x="24" y="17" width="10" height="10" rx="4" fill="${colors[i]}" stroke="#131a25" stroke-width="1.5"/><path d="M27 20h4" stroke="#fff" opacity=".5"/></g></svg><span class="impact">✷</span>`;$('pieces').append(p);}}
function pieceAt(i,pos){const {row,col}=E.coords(pos),board=$('board'),w=board.clientWidth,h=board.clientHeight,cw=(w-30)/6,ch=(h-24)/5;const p=$('piece-'+i);p.style.left=(col*(cw+6)+cw*(i%2?.7:.3))+'px';p.style.top=(row*(ch+6)+ch*(i<2?.48:.8))+'px';p.classList.toggle('selected',state.selected===i);}
function render(){for(let i=0;i<4;i++)pieceAt(i,state.teams[i].position);$('teams').replaceChildren();state.teams.forEach((t,i)=>{const b=el('button','team-card'+(state.selected===i?' active':''));b.style.setProperty('--team',colors[i]);b.setAttribute('aria-pressed',state.selected===i);b.disabled=busy||!!state.pending||!!state.ended;const top=el('div','team-top');top.append(avatar(i),el('span','team-name','Kelompok '+(i+1)));const bottom=el('div','team-bottom');bottom.append(el('strong','',t.points),el('small','','poin'),el('small','team-position','Petak '+t.position));const track=el('div','progress-track'),fill=el('i');fill.style.width=((t.position-1)/29*100)+'%';track.append(fill);b.append(top,bottom,track);b.onclick=()=>{state.selected=i;persist();render();};$('teams').append(b);});
$('selection').replaceChildren(avatar(state.selected));const desc=el('div');desc.append(el('strong','','Kelompok '+(state.selected+1)),el('small','',state.ended?'Permainan selesai':busy?'Bidak sedang bergerak':state.pending?'Sedang menjawab':'Siap menerima tantangan'));$('selection').append(desc);
for(const level of ['easy','hard']){$(level+'Count').textContent=remaining(level).length+' soal tersedia';$(level+'Btn').disabled=busy||!!state.pending||!!state.ended||!remaining(level).length;}
$('roundCount').textContent=state.used.length+' soal';$('bankCount').textContent=bank.length;$('undoBtn').disabled=busy||!!state.pending||!history.length;$('bankBtn').disabled=busy||!!state.pending;$('resetBtn').disabled=busy||!!state.pending;document.querySelectorAll('[data-move]').forEach(b=>b.disabled=busy||!!state.pending||!!state.ended);
$('activity').replaceChildren();if(!state.logs.length){const d=el('div','activity-empty');d.append(el('span','','✦'),el('p','','Arena siap. Siapa yang berani duluan?'));$('activity').append(d);}else state.logs.slice(0,5).forEach(l=>{const d=el('div','log-item');d.style.setProperty('--team',colors[l.team]);d.append(el('i'),el('span','','K'+(l.team+1)+' · '+l.label),el('b',l.delta<0?'negative':'',l.delta>0?'+'+l.delta:l.delta===0?'—':String(l.delta)));$('activity').append(d);});}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:ms));
async function animate(i,from,to,delta){const p=$('piece-'+i);if(delta===0)return;const neighbor=Math.max(1,Math.min(30,from+(delta>0?1:-1)));const a=E.coords(from),b=E.coords(neighbor);let angle=b.row<a.row?-90:b.row>a.row?90:b.col<a.col?180:0;if(delta<0)angle=(angle+180)%360;p.querySelector('.fighter').style.rotate=angle+'deg';p.classList.add(delta>0?'punching':'hit');await delay(440);p.classList.remove('punching','hit');p.querySelector('.fighter').style.rotate='';const step=to>=from?1:-1;for(let n=from;n!==to;){n+=step;pieceAt(i,n);await delay(240);}}
function showLetters(reveal){$('letterBoxes').replaceChildren();const answer=state.pending.question.answer;for(const word of answer.split(/\s+/)){const w=el('div','letter-word');for(const ch of Array.from(word)){const isLetter=/[\p{L}\p{N}]/u.test(ch);w.append(el('span','letter'+(reveal?' revealed':''),reveal||!isLetter?ch:''));}$('letterBoxes').append(w);}$('letterHint').textContent=Array.from(answer).filter(c=>/[\p{L}\p{N}]/u.test(c)).length+' huruf / angka · '+answer.split(/\s+/).length+' kata';}
function updateTimer(){
  const p=state.pending;if(!p)return;
  $('timer').replaceChildren(document.createTextNode(Math.ceil(p.ms/1000)),el('span','','DETIK'));
  $('timer').classList.toggle('urgent',p.ms<=3000);
  $('timerBtn').textContent=p.running?'Ⅱ Pause':'▷ Mulai';$('timerBtn').disabled=!!p.result;
  $('timerLabel').textContent=p.result?'Soal selesai':p.running?'Waktunya menjawab!':'Timer dijeda';
  $('answerInput').disabled=!!p.result||!p.running;
  $('submitAnswerBtn').disabled=!!p.result||!p.running;
}
function stopTimer(){clearInterval(timerId);timerId=null;if(state.pending?.running){state.pending.ms=Math.max(0,deadline-Date.now());state.pending.running=false;state.pending.deadline=null;}}
function tick(){const p=state.pending;if(!p?.running||p.result)return;p.ms=Math.max(0,deadline-Date.now());updateTimer();if(p.ms<=0)void assess('timeout');}
function runTimer(resume=false){
  const p=state.pending;if(!p||p.result||(p.running&&!resume))return;
  deadline=resume&&Number.isFinite(p.deadline)?p.deadline:Date.now()+p.ms;
  p.running=true;p.deadline=deadline;clearInterval(timerId);timerId=setInterval(tick,80);persist();tick();
}
function showQuestion(){
  const p=state.pending;
  $('questionTeam').replaceChildren(avatar(p.team),document.createTextNode('Kelompok '+(p.team+1)));
  $('questionLevel').textContent=p.question.level==='easy'?'MUDAH · +1 PETAK':'SULIT · +3 PETAK';
  $('questionText').textContent=p.question.text;$('answerInput').value=p.answer||'';
  showLetters(false);$('answerForm').hidden=false;$('cancelQuestionBtn').hidden=false;
  $('questionFeedback').textContent='';
  updateTimer();if(!$('questionDialog').open)$('questionDialog').showModal();
}
function startQuestion(level){
  if(busy||state.pending||state.ended)return;const available=remaining(level);if(!available.length)return;
  const question=available[Math.floor(Math.random()*available.length)];
  state.pending={team:state.selected,question:clone(question),ms:10000,running:false,deadline:null,result:null,answer:''};
  showQuestion();runTimer();$('answerInput').focus();render();persist();
}
async function assess(result){
  if(!state.pending||state.pending.result||busy)return;
  if(result!=='timeout'&&state.pending.running&&Date.now()>=deadline)result='timeout';
  stopTimer();remember();const p=state.pending,from=state.teams[p.team].position;
  E.grade(state,result,bankTotal());busy=true;persist();render();pieceAt(p.team,from);
  $('questionDialog').close();
  // Paint the uncovered board before starting any punch or recoil animation.
  $('piece-'+p.team).scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  await animate(p.team,from,state.teams[p.team].position,p.delta);
  busy=false;nextRound();
}
function submitAnswer(event){
  event.preventDefault();const p=state.pending;if(!p||p.result||busy)return;
  p.answer=$('answerInput').value;
  const result=E.answerResult(p,p.answer);
  if(result){void assess(result);return;}
  $('questionFeedback').textContent=p.running?'Isi jawaban sebelum mengirim.':'Tekan Mulai untuk melanjutkan timer sebelum menjawab.';
  persist();
}
function nextRound(){
  if(!state.pending?.result||busy)return;
  const p=state.pending;
  const message=p.result==='correct'?'Benar! +'+p.delta+' poin.':p.result==='wrong'?'Jawaban salah. −1 poin (minimum 0).':'Waktu habis. Poin dan posisi tetap.';
  stopTimer();state.pending=null;$('questionDialog').close();persist();render();
  toast('Kelompok '+(p.team+1)+' · '+message+' Kunci: '+p.question.answer+'.');
  if(state.ended)showWinner();
}
function showWinner(){const end=state.ended;if(!end)return;$('winnerTitle').textContent=end.winners.length>1?'Kemenangan bersama!':'Kelompok '+(end.winners[0]+1)+' menang!';$('winnerReason').textContent=end.reason==='finish'?'Garis akhir ditaklukkan. Luar biasa!':'Bank soal habis. '+(end.winners.length>1?'Poin tertinggi diraih bersama.':'Poin tertinggi menjadi juara.');$('winnerScores').replaceChildren();state.teams.map((t,i)=>({...t,i})).sort((a,b)=>b.points-a.points).forEach(t=>{const row=el('div','winner-score');row.append(avatar(t.i),el('span','','Kelompok '+(t.i+1)),el('b','',t.points+' poin'));$('winnerScores').append(row);});if(!$('winnerDialog').open)$('winnerDialog').showModal();}
let confirmAction=null;function confirmActionDialog(title,text,action){$('confirmTitle').textContent=title;$('confirmText').textContent=text;confirmAction=action;$('confirmDialog').showModal();}
$('confirmYes').onclick=()=>{$('confirmDialog').close();const fn=confirmAction;confirmAction=null;fn?.();};$('confirmNo').onclick=()=>{$('confirmDialog').close();confirmAction=null;};
function resetGame(){confirmActionDialog('Mulai permainan baru?','Semua posisi, poin, dan riwayat akan direset. Bank soal tetap tersimpan.',()=>{stopTimer();for(const d of document.querySelectorAll('dialog[open]'))d.close();state=E.initial();history=[];persist();render();toast('Permainan baru siap. Semua kelompok di Start.');});}
function resetEditor(){$('questionForm').reset();$('editId').value='';$('cancelEditBtn').hidden=true;$('saveQuestionBtn').textContent='Tambah soal';$('editorStatus').textContent='Tambahkan soal sesuai materi kelasmu.';}
function renderBank(){$('bankList').replaceChildren();const filter=$('bankFilter').value;const list=bank.filter(q=>filter==='all'||q.level===filter);if(!list.length)$('bankList').append(el('p','muted','Belum ada soal di kategori ini. Tambahkan lewat formulir di atas.'));for(const q of list){const row=el('div','bank-item'),content=el('div'),actions=el('div','actions');content.append(el('p','',q.text),el('small','',(q.level==='easy'?'Mudah':'Sulit')+' · '+q.answer+(state.used.includes(q.id)?' · Sudah dipakai':'')));const edit=el('button','quiet','Edit'),del=el('button','quiet','Hapus');edit.onclick=()=>{$('editId').value=q.id;$('editLevel').value=q.level;$('editText').value=q.text;$('editAnswer').value=q.answer;$('cancelEditBtn').hidden=false;$('saveQuestionBtn').textContent='Simpan edit';$('editorStatus').textContent='Mengedit soal terpilih.';$('editText').focus();};del.onclick=()=>confirmActionDialog('Hapus soal ini?',q.text,()=>{bank=bank.filter(x=>x.id!==q.id);if($('editId').value===q.id)resetEditor();persist();renderBank();render();});actions.append(edit,del);row.append(content,actions);$('bankList').append(row);}}
$('questionForm').onsubmit=e=>{e.preventDefault();try{const question=validateBank([{id:$('editId').value||crypto.randomUUID(),level:$('editLevel').value,text:$('editText').value,answer:$('editAnswer').value}])[0];const index=bank.findIndex(q=>q.id===question.id);if(index>=0)bank[index]=question;else{if(bank.length>=1000)throw Error('Batas bank soal adalah 1.000 soal.');bank.push(question);}resetEditor();$('editorStatus').textContent='Soal berhasil disimpan.';persist();renderBank();render();}catch(err){$('editorStatus').textContent=err.message;}};
$('bankBtn').onclick=()=>{resetEditor();renderBank();$('bankDialog').showModal();};$('bankFilter').onchange=renderBank;$('cancelEditBtn').onclick=resetEditor;
$('exportBtn').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(bank,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='bank-soal-adu-pintar.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);};
$('importBtn').onclick=()=>$('importFile').click();$('importFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>2000000)throw Error('File terlalu besar. Maksimal 2 MB.');const imported=validateBank(JSON.parse(await file.text()));confirmActionDialog('Ganti bank soal & reset permainan?','Impor '+imported.length+' soal akan mengganti bank soal dan mengembalikan semua kelompok ke Start. Ekspor bank saat ini terlebih dahulu jika diperlukan.',()=>{bank=imported;state=E.initial();history=[];persist();resetEditor();renderBank();render();toast('Bank soal berhasil diimpor.');});}catch(err){$('editorStatus').textContent='Impor gagal: '+err.message;}e.target.value='';};
$('bankDialog').addEventListener('close',()=>{if(!state.ended&&state.used.length&&remaining().length===0){state.ended=E.outcome(state,bankTotal());persist();render();if(state.ended)showWinner();}});
$('easyBtn').onclick=()=>startQuestion('easy');$('hardBtn').onclick=()=>startQuestion('hard');$('answerForm').onsubmit=submitAnswer;$('timerBtn').onclick=()=>{if(state.pending?.running){stopTimer();updateTimer();persist();}else runTimer();};$('answerInput').oninput=e=>{if(state.pending){state.pending.answer=e.target.value;persist();}};
$('cancelQuestionBtn').onclick=()=>{stopTimer();confirmActionDialog('Batalkan soal ini?','Soal tidak dianggap terpakai. Poin dan posisi tidak berubah.',()=>{state.pending=null;$('questionDialog').close();persist();render();});updateTimer();persist();};
$('questionDialog').addEventListener('cancel',e=>e.preventDefault());
$('undoBtn').onclick=()=>{if(!history.length||busy||state.pending)return;state=history.pop();state.pending=null;persist();render();toast('Aksi terakhir dibatalkan.');};
document.querySelectorAll('[data-move]').forEach(b=>b.onclick=async()=>{if(busy||state.pending||state.ended)return;remember();const i=state.selected,delta=Number(b.dataset.move),from=state.teams[i].position;E.move(state,i,delta);state.logs.unshift({team:i,delta,label:'Koreksi host'});state.ended=E.outcome(state,bankTotal());busy=true;persist();render();pieceAt(i,from);await animate(i,from,state.teams[i].position,delta);busy=false;persist();render();if(state.ended)showWinner();});
$('rulesBtn').onclick=()=>$('rulesDialog').showModal();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());$('resetBtn').onclick=resetGame;$('winnerResetBtn').onclick=resetGame;$('viewBoardBtn').onclick=()=>$('winnerDialog').close();
$('fullscreenBtn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Gunakan F11 untuk layar penuh di browser.');}};
document.addEventListener('visibilitychange',()=>{tick();persist();});
window.addEventListener('beforeunload',()=>{persist();});
buildBoard();new ResizeObserver(()=>{if(!busy)state.teams.forEach((t,i)=>pieceAt(i,t.position));}).observe($('board'));render();persist();if(state.pending){if(state.pending.result)nextRound();else{showQuestion();if(state.pending.running)runTimer(true);}}else if(state.ended)showWinner();
})();

